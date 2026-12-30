import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestMethods,
	IHttpRequestOptions,
	ILoadOptionsFunctions,
	INodeExecutionData,
	INodeListSearchResult,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError, UserError } from 'n8n-workflow';

import { properties } from './description';
import {
	parseJson,
	toFormat,
	toKeepAlive,
	toMessages,
	toModelOptions,
	toOutput,
	toQuestions,
	toThink,
	toTools,
} from './request';

const CREDENTIALS = 'ollamaNativeApi';

async function send(
	context: IExecuteFunctions | ILoadOptionsFunctions,
	method: IHttpRequestMethods,
	path: string,
	request: Partial<IHttpRequestOptions> = {},
) {
	const { baseUrl } = await context.getCredentials(CREDENTIALS);
	return await context.helpers.httpRequestWithAuthentication.call(context, CREDENTIALS, {
		method,
		url: `${String(baseUrl).replace(/\/+$/, '')}${path}`,
		json: true,
		...request,
	});
}

/** Ollama reports errors as {"error": "..."}, which should be shown to the user */
function getApiMessage(error: unknown): string | undefined {
	const { response, context } = error as {
		response?: { body?: IDataObject; data?: IDataObject };
		context?: { data?: IDataObject };
	};
	const message = (response?.body ?? response?.data ?? context?.data)?.error;
	return typeof message === 'string' ? message : undefined;
}

function getModel(context: IExecuteFunctions, itemIndex: number): string {
	const model = context.getNodeParameter('model', itemIndex, '', { extractValue: true }) as string;
	if (!model) {
		throw new NodeOperationError(context.getNode(), 'No model selected', { itemIndex });
	}
	return model;
}

async function getImages(
	context: IExecuteFunctions,
	itemIndex: number,
	fields: unknown,
): Promise<string[] | undefined> {
	const images: string[] = [];
	for (const field of String(fields ?? '').split(',')) {
		if (!field.trim()) continue;
		const buffer = await context.helpers.getBinaryDataBuffer(itemIndex, field.trim());
		images.push(buffer.toString('base64'));
	}
	return images.length ? images : undefined;
}

/** Settings shared by the chat, generate and embed endpoints */
function getInferenceBody(context: IExecuteFunctions, itemIndex: number) {
	const options = context.getNodeParameter('options', itemIndex, {}) as IDataObject;
	const body: IDataObject = {
		model: getModel(context, itemIndex),
		options: toModelOptions(
			context.getNodeParameter('modelParameters', itemIndex, {}) as IDataObject,
		),
	};
	if (options.keep_alive !== undefined && options.keep_alive !== '') {
		body.keep_alive = toKeepAlive(options.keep_alive);
	}
	if (options.truncate !== undefined) body.truncate = options.truncate;
	return { body, options };
}

async function generate(
	context: IExecuteFunctions,
	itemIndex: number,
	resource: 'chat' | 'completion',
): Promise<IDataObject> {
	const get = <T>(name: string, fallback: T) =>
		context.getNodeParameter(name, itemIndex, fallback) as T;

	const { body, options } = getInferenceBody(context, itemIndex);
	const system = get<string>('systemPrompt', '');
	const prompt = get<string>('prompt', '');
	const images = await getImages(context, itemIndex, options.images);
	const thinking = get<string>('thinking', 'default');
	const think = toThink(thinking, thinking === 'custom' ? get<string>('thinkingLevel', '') : '');

	const outputFormat = get<string>('outputFormat', 'text');
	const schema =
		outputFormat === 'schema'
			? {
					rootType: get<string>('rootType', 'object'),
					rootItemType: get<string>('rootItemType', 'object'),
					rootDefinitionName: get<string>('rootDefinitionName', ''),
					rootAdditionalProperties: get('rootAdditionalProperties', false),
					schemaProperties: get('schemaProperties', {}),
					schemaDefinitions: get('schemaDefinitions', {}),
				}
			: {};
	const format = toFormat({
		outputFormat,
		jsonSchema: outputFormat === 'rawSchema' ? get<string>('jsonSchema', '') : undefined,
		...schema,
	});

	Object.assign(body, { stream: false, think, format });
	for (const key of ['logprobs', 'top_logprobs', 'shift']) {
		if (options[key] !== undefined) body[key] = options[key];
	}

	if (resource === 'chat') {
		const messages: IDataObject[] = [];
		if (system) messages.push({ role: 'system', content: system });
		const history = parseJson(options.historyJson ?? [], 'The message history');
		if (!Array.isArray(history)) throw new UserError('The message history must be an array');
		messages.push(...(history as IDataObject[]), ...toMessages(options.previousMessages));
		// Without prompt, e.g. to answer a tool result, the history is sent as is
		if (prompt || images) messages.push({ role: 'user', content: prompt, images });
		body.messages = messages;
		const tools = toTools(options.tools);
		if (tools.length) body.tools = tools;
	} else {
		Object.assign(body, {
			prompt,
			images,
			system: system || undefined,
			suffix: options.suffix || undefined,
			template: options.template || undefined,
			raw: options.raw,
		});
		const previous = parseJson(options.context ?? [], 'The context');
		if (Array.isArray(previous) && previous.length) body.context = previous;
	}

	const response = (await send(
		context,
		'POST',
		resource === 'chat' ? '/api/chat' : '/api/generate',
		{ body, timeout: Number(options.timeout ?? 600) * 1000 },
	)) as IDataObject;

	const result = toOutput(response, {
		think,
		structured: format !== undefined && options.parseJson !== false,
	});
	// JSON.stringify() drops unset fields, so this is what was actually sent
	if (options.includeRequest) result.request = JSON.parse(JSON.stringify(body)) as IDataObject;
	return result;
}

async function embed(context: IExecuteFunctions, itemIndex: number): Promise<IDataObject> {
	const { body, options } = getInferenceBody(context, itemIndex);
	const input = ([] as unknown[]).concat(context.getNodeParameter('input', itemIndex, [])).flat();
	if (!input.length) throw new UserError('Add at least one input');
	body.input = input as string[];
	if (options.dimensions !== undefined) body.dimensions = options.dimensions;

	const response = (await send(context, 'POST', '/api/embed', {
		body,
		timeout: Number(options.timeout ?? 600) * 1000,
	})) as IDataObject;
	if (options.includeRequest) response.request = JSON.parse(JSON.stringify(body)) as IDataObject;
	return response;
}

async function decide(context: IExecuteFunctions, itemIndex: number): Promise<IDataObject> {
	const options = context.getNodeParameter('decisionOptions', itemIndex, {}) as IDataObject;
	return (await send(context, 'POST', '/v1/systemone', {
		body: {
			model: getModel(context, itemIndex),
			state: context.getNodeParameter('state', itemIndex) as string,
			questions: toQuestions(context.getNodeParameter('questions', itemIndex, {})),
			images: await getImages(context, itemIndex, options.images),
			keep_alive: options.keep_alive ? toKeepAlive(options.keep_alive) : undefined,
		},
	})) as IDataObject;
}

/**
 * Only reading models and (un)loading them is allowed, nothing which persistently changes the
 * server. Operations may come from a crafted workflow, so anything unknown must be rejected.
 */
async function manageModel(
	context: IExecuteFunctions,
	itemIndex: number,
	operation: string,
): Promise<IDataObject | IDataObject[]> {
	if (operation === 'getAll' || operation === 'getRunning') {
		const path = operation === 'getAll' ? '/api/tags' : '/api/ps';
		return ((await send(context, 'GET', path)) as { models: IDataObject[] }).models;
	}

	const fields = context.getNodeParameter('modelFields', itemIndex, {}) as IDataObject;

	if (operation === 'get') {
		return (await send(context, 'POST', '/api/show', {
			body: { model: getModel(context, itemIndex), verbose: fields.verbose },
		})) as IDataObject;
	}
	if (operation === 'load' || operation === 'unload') {
		const keepAlive = operation === 'unload' ? 0 : fields.keep_alive;
		return (await send(context, 'POST', '/api/generate', {
			// Loading large models may take a long time
			timeout: 6 * 60 * 60 * 1000,
			body: {
				model: getModel(context, itemIndex),
				stream: false,
				keep_alive:
					keepAlive === undefined || keepAlive === '' ? undefined : toKeepAlive(keepAlive),
			},
		})) as IDataObject;
	}

	throw new NodeOperationError(context.getNode(), `Unknown operation "${operation}"`, {
		itemIndex,
	});
}

async function run(
	context: IExecuteFunctions,
	itemIndex: number,
): Promise<IDataObject | IDataObject[]> {
	const resource = context.getNodeParameter('resource', itemIndex) as string;
	const operation = context.getNodeParameter('operation', itemIndex) as string;

	switch (resource) {
		case 'chat':
		case 'completion':
			return await generate(context, itemIndex, resource);
		case 'decision':
			return await decide(context, itemIndex);
		case 'embedding':
			return await embed(context, itemIndex);
		case 'model':
			return await manageModel(context, itemIndex, operation);
		case 'web': {
			// The operation becomes part of the URL, so it must not be arbitrary
			if (operation !== 'search' && operation !== 'fetch') {
				throw new NodeOperationError(context.getNode(), `Unknown operation "${operation}"`, {
					itemIndex,
				});
			}
			const body =
				operation === 'search'
					? {
							query: context.getNodeParameter('query', itemIndex) as string,
							max_results: context.getNodeParameter('maxResults', itemIndex) as number,
						}
					: { url: context.getNodeParameter('url', itemIndex) as string };
			return (await send(context, 'POST', `/api/web_${operation}`, { body })) as IDataObject;
		}
		case 'server': {
			if (operation === 'getUsage') {
				const qs = context.getNodeParameter('usageOptions', itemIndex, {}) as IDataObject;
				return (await send(context, 'GET', '/api/usage', { qs })) as IDataObject;
			}
			const path = operation === 'getBalance' ? '/api/balance' : '/api/version';
			return (await send(context, 'GET', path)) as IDataObject;
		}
		default:
			throw new NodeOperationError(context.getNode(), `Unknown resource "${resource}"`, {
				itemIndex,
			});
	}
}

export class OllamaNative implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Ollama Native',
		name: 'ollamaNative',
		icon: { light: 'file:ollamaNative.svg', dark: 'file:ollamaNative.dark.svg' },
		group: ['transform'],
		version: [1],
		subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
		description: 'Chat with Ollama models, with structured output and separated thinking',
		defaults: { name: 'Ollama Native' },
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		// No AI tool variant: it looks like this node, but is round and only has a tool connector.
		// The property must still be there for the linter, and its type does not allow false.
		usableAsTool: undefined,
		credentials: [{ name: CREDENTIALS, required: true }],
		properties,
	};

	methods = {
		listSearch: {
			async searchModels(
				this: ILoadOptionsFunctions,
				filter?: string,
			): Promise<INodeListSearchResult> {
				const { models } = (await send(this, 'GET', '/api/tags')) as {
					models: Array<{ name: string }>;
				};
				return {
					results: models
						.filter(({ name }) => !filter || name.toLowerCase().includes(filter.toLowerCase()))
						.map(({ name }) => ({ name, value: name })),
				};
			},
		},
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let itemIndex = 0; itemIndex < items.length; itemIndex++) {
			try {
				const result = await run(this, itemIndex);
				returnData.push(
					...([] as IDataObject[])
						.concat(result)
						.map((json) => ({ json, pairedItem: { item: itemIndex } })),
				);
			} catch (error) {
				const message = getApiMessage(error) ?? (error as Error).message;
				if (this.continueOnFail()) {
					returnData.push({ json: { error: message }, pairedItem: { item: itemIndex } });
					continue;
				}
				if ((error as { httpCode?: string }).httpCode || getApiMessage(error)) {
					throw new NodeApiError(this.getNode(), error as JsonObject, { message, itemIndex });
				}
				throw new NodeOperationError(this.getNode(), error as Error, { itemIndex });
			}
		}

		return [returnData];
	}
}
