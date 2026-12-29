import type { IDataObject } from 'n8n-workflow';
import { UserError } from 'n8n-workflow';

import {
	buildObject,
	buildSchema,
	toDefinitions,
	type SchemaField,
} from './schema';

/** Collections of repeated values as stored by n8n */
type Rows<K extends string> = { [key in K]?: IDataObject[] };

export function toKeepAlive(value: unknown): string | number {
	const text = String(value).trim();
	return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) : text;
}

export function toThink(mode: string, customLevel: string): boolean | string | undefined {
	if (mode === 'default') return undefined;
	if (mode === 'enabled') return true;
	if (mode === 'disabled') return false;
	if (mode !== 'custom') return mode;
	if (!customLevel.trim()) throw new UserError('The custom thinking level is empty');
	return customLevel.trim();
}

const unescape = (text: string) =>
	text.replace(/\\([nrt])/g, (_, char: string) => ({ n: '\n', r: '\r', t: '\t' })[char] as string);

/** Converts the "Model Parameters" collection into the API's "options" object */
export function toModelOptions(parameters: IDataObject): IDataObject | undefined {
	const { custom, stop, ...result } = parameters;

	const stops = ([] as string[]).concat((stop as string[] | undefined) ?? []).filter(Boolean);
	if (stops.length) result.stop = stops.map(unescape);

	for (const { name, type, value } of (custom as Rows<'parameter'> | undefined)?.parameter ?? []) {
		const key = String(name ?? '').trim();
		if (!key) throw new UserError('Every custom parameter needs a name');
		const text = String(value ?? '');
		if (type === 'number') {
			if (!text.trim() || !Number.isFinite(Number(text))) {
				throw new UserError(`Custom parameter "${key}" is not a number`);
			}
			result[key] = Number(text);
		} else if (type === 'boolean') {
			if (text !== 'true' && text !== 'false') {
				throw new UserError(`Custom parameter "${key}" must be "true" or "false"`);
			}
			result[key] = text === 'true';
		} else {
			result[key] = text;
		}
	}

	return Object.keys(result).length ? result : undefined;
}

export function parseJson(value: unknown, what: string): unknown {
	if (typeof value !== 'string') return value;
	let reason: string;
	try {
		return JSON.parse(value);
	} catch (error) {
		reason = (error as Error).message;
	}
	throw new UserError(`${what} is not valid JSON: ${reason}`);
}

export interface FormatSettings {
	outputFormat: string;
	jsonSchema?: unknown;
	rootType?: string;
	rootItemType?: string;
	rootDefinitionName?: string;
	rootAdditionalProperties?: boolean;
	schemaProperties?: { field?: SchemaField[] };
	schemaDefinitions?: { field?: SchemaField[] };
}

/** Value of the API's "format" field */
export function toFormat(settings: FormatSettings): string | IDataObject | undefined {
	if (settings.outputFormat === 'json') return 'json';

	if (settings.outputFormat === 'rawSchema') {
		const schema = parseJson(settings.jsonSchema, 'The JSON Schema');
		if (!schema || typeof schema !== 'object' || Array.isArray(schema)) {
			throw new UserError('The JSON Schema must be an object');
		}
		return schema as IDataObject;
	}

	if (settings.outputFormat !== 'schema') return undefined;

	const definitions = toDefinitions(settings.schemaDefinitions?.field);
	const fields = settings.schemaProperties?.field;

	if (settings.rootType !== 'array') {
		return buildObject(fields, settings.rootAdditionalProperties, definitions);
	}

	return buildSchema(
		{
			type: 'array',
			itemType: settings.rootItemType,
			definitionName: settings.rootDefinitionName,
			properties: { field: fields },
			additionalProperties: settings.rootAdditionalProperties,
		},
		definitions,
	);
}

export function toMessages(rows: unknown): IDataObject[] {
	return ((rows as Rows<'message'> | undefined)?.message ?? []).map(
		({ role, content, tool_name }) => ({
			role,
			content,
			...(role === 'tool' && tool_name ? { tool_name } : {}),
		}),
	);
}

export function toTools(rows: unknown): IDataObject[] {
	return ((rows as Rows<'tool'> | undefined)?.tool ?? []).map((tool) => {
		const name = String(tool.name ?? '').trim();
		if (!name) throw new UserError('Every tool needs a name');
		return {
			type: 'function',
			function: {
				name,
				description: tool.description,
				parameters: buildObject(
					(tool.properties as { field?: SchemaField[] } | undefined)?.field,
					false,
					new Map(),
					name,
				),
			},
		};
	});
}

export function toQuestions(rows: unknown): IDataObject {
	const questions = new Map<string, IDataObject>();

	for (const row of (rows as Rows<'question'> | undefined)?.question ?? []) {
		const name = String(row.name ?? '').trim();
		if (!name) throw new UserError('Every question needs a name');
		if (questions.has(name)) throw new UserError(`Duplicate question "${name}"`);

		const question: IDataObject = { type: row.type, instructions: row.instructions };
		const criteria = ([] as string[]).concat((row.criteria as string[] | undefined) ?? []);

		if (row.type === 'score') {
			question.criteria = criteria;
		} else if (row.type === 'choice') {
			question.criteria = Object.fromEntries(
				criteria.map((entry) => {
					const [label, ...rest] = entry.split(':');
					return [label.trim(), rest.join(':').trim() || null];
				}),
			) as IDataObject;
		} else if (row.trueDescription || row.falseDescription) {
			question.criteria = {
				...(row.trueDescription ? { true: row.trueDescription } : {}),
				...(row.falseDescription ? { false: row.falseDescription } : {}),
			};
		}

		questions.set(name, question);
	}

	if (!questions.size) throw new UserError('Add at least one question');
	return Object.fromEntries(questions) as IDataObject;
}

/**
 * Models without native thinking support may put their reasoning inline.
 * Only a block at the very beginning counts, to not damage the actual response.
 */
function splitInlineThinking(content: string): { thinking: string; output: string } {
	const match = /^\s*<think(?:ing)?>([\s\S]*?)(?:<\/think(?:ing)?>\s*|$)/.exec(content);
	if (!match) return { thinking: '', output: content };
	return { thinking: match[1].trim(), output: content.slice(match[0].length) };
}

export interface ResponseSettings {
	think: boolean | string | undefined;
	structured: boolean;
}

/** Turns a chat or generate response into the node's output */
export function toOutput(response: IDataObject, settings: ResponseSettings): IDataObject {
	const { message, response: completion, thinking: ownThinking, ...metadata } = response;
	const chat = message as IDataObject | undefined;

	const inline = splitInlineThinking(String((chat ? chat.content : completion) ?? ''));
	const thinking = String((chat ? chat.thinking : ownThinking) ?? '') || inline.thinking;

	const result: IDataObject = {
		thinking: settings.think === false || !thinking ? null : thinking,
		output: inline.output,
		model: metadata.model,
		done: metadata.done,
		...metadata,
	};
	if (chat?.tool_calls) result.tool_calls = chat.tool_calls;

	if (settings.structured && inline.output.trim()) {
		try {
			result.output = JSON.parse(inline.output) as IDataObject;
		} catch (error) {
			// Usually caused by hitting the output token limit
			result.output_parse_error = (error as Error).message;
		}
	}

	return result;
}
