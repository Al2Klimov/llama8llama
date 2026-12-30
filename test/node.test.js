const test = require('node:test');
const assert = require('node:assert');

const { buildSchema, toDefinitions } = require('../dist/nodes/OllamaNative/schema');
const request = require('../dist/nodes/OllamaNative/request');
const { OllamaNative } = require('../dist/nodes/OllamaNative/OllamaNative.node');

const fields = (...field) => ({ field });

test('schema editor builds nested objects, arrays, enums and required lists', () => {
	const format = request.toFormat({
		outputFormat: 'schema',
		rootType: 'object',
		schemaProperties: fields(
			{ name: 'title', type: 'string', description: 'Title', allowedValues: ['a', 'b'] },
			{ name: 'count', type: 'integer', required: false, allowedValues: ['1'], nullable: true },
			{
				name: 'matrix',
				type: 'array',
				itemType: 'object',
				arrayDepth: 2,
				constraints: { minItems: 1 },
				properties: fields({ name: 'ok', type: 'boolean' }, { name: 'none', type: 'null' }),
			},
		),
	});

	assert.deepStrictEqual(format, {
		type: 'object',
		properties: {
			title: { type: 'string', enum: ['a', 'b'], description: 'Title' },
			count: { type: ['integer', 'null'], enum: [1, null] },
			matrix: {
				type: 'array',
				minItems: 1,
				items: {
					type: 'array',
					items: {
						type: 'object',
						properties: { ok: { type: 'boolean' }, none: { type: 'null' } },
						required: ['ok', 'none'],
						additionalProperties: false,
					},
				},
			},
		},
		required: ['title', 'matrix'],
		additionalProperties: false,
	});
});

test('schema editor resolves definitions and rejects invalid input', () => {
	const definitions = toDefinitions([
		{ name: 'a', type: 'object', properties: fields({ name: 'b', type: 'reference', definitionName: 'b' }) },
		{ name: 'b', type: 'string' },
		{ name: 'loop', type: 'array', itemType: 'reference', definitionName: 'loop' },
	]);
	assert.deepStrictEqual(
		buildSchema({ type: 'reference', definitionName: 'a' }, definitions).properties,
		{ b: { type: 'string' } },
	);
	assert.throws(() => buildSchema({ type: 'reference', definitionName: 'loop' }, definitions), /Recursive/);
	assert.throws(() => buildSchema({ type: 'reference', definitionName: 'x' }, definitions), /unknown/);
	for (const properties of [
		[{ name: '' }],
		[{ name: 'x' }, { name: 'x' }],
		[{ name: 'x', type: 'number', allowedValues: ['one'] }],
	]) {
		assert.throws(() => request.toFormat({ outputFormat: 'schema', schemaProperties: fields(...properties) }));
	}
	assert.throws(() => request.toFormat({ outputFormat: 'rawSchema', jsonSchema: '{' }), /not valid JSON/);
});

test('model parameters and keep alive are converted', () => {
	assert.deepStrictEqual(
		request.toModelOptions({
			temperature: 0,
			stop: ['\\n', ''],
			custom: { parameter: [{ name: 'mirostat', type: 'number', value: '2' }] },
		}),
		{ temperature: 0, stop: ['\n'], mirostat: 2 },
	);
	assert.strictEqual(request.toModelOptions({}), undefined);
	assert.strictEqual(request.toKeepAlive('-1'), -1);
	assert.strictEqual(request.toKeepAlive('10m'), '10m');
});

test('thinking and final output stay separate', () => {
	const output = (message, think) =>
		request.toOutput({ model: 'm', done: true, message }, { think, structured: false });

	assert.deepStrictEqual(output({ content: 'Hi', thinking: 'Hmm' }, true), {
		thinking: 'Hmm',
		output: 'Hi',
		model: 'm',
		done: true,
	});
	assert.strictEqual(output({ content: 'Hi', thinking: 'Hmm' }, false).thinking, null);
	assert.strictEqual(output({ content: 'Hi' }).thinking, null);
	assert.deepStrictEqual(
		[output({ content: '<think>a</think>\nb' }).thinking, output({ content: '<think>a</think>\nb' }).output],
		['a', 'b'],
	);
	assert.strictEqual(output({ content: '<think>cut off' }).output, '');
	assert.strictEqual(output({ content: 'Use <think> tags' }).output, 'Use <think> tags');
});

function execute(parameters, response, requests = []) {
	const context = {
		getInputData: () => [{ json: {} }],
		getNodeParameter: (name, _index, fallback) => parameters[name] ?? fallback,
		getCredentials: async () => ({ baseUrl: 'http://ollama:11434/' }),
		getNode: () => ({ name: 'Ollama' }),
		continueOnFail: () => false,
		helpers: {
			httpRequestWithAuthentication: async (_name, options) => {
				requests.push(options);
				return response;
			},
		},
	};
	return new OllamaNative().execute.call(context).then(([items]) => ({ items, requests }));
}

test('chat sends a non-streaming request with structured output', async () => {
	const { items, requests } = await execute(
		{
			resource: 'chat',
			operation: 'send',
			model: 'm',
			systemPrompt: 'Be brief',
			prompt: 'Hi',
			thinking: 'disabled',
			outputFormat: 'schema',
			schemaProperties: fields({ name: 'answer' }),
			modelParameters: { seed: 1 },
			options: { keep_alive: '0' },
		},
		{ model: 'm', done: true, message: { content: '{"answer":"yes"}' }, eval_count: 3 },
	);

	assert.strictEqual(requests[0].url, 'http://ollama:11434/api/chat');
	assert.strictEqual(requests[0].body.stream, false);
	assert.strictEqual(requests[0].body.think, false);
	assert.strictEqual(requests[0].body.keep_alive, 0);
	assert.deepStrictEqual(requests[0].body.options, { seed: 1 });
	assert.deepStrictEqual(requests[0].body.messages, [
		{ role: 'system', content: 'Be brief' },
		{ role: 'user', content: 'Hi', images: undefined },
	]);
	assert.deepStrictEqual(requests[0].body.format.required, ['answer']);
	assert.deepStrictEqual(items[0].json, {
		thinking: null,
		output: { answer: 'yes' },
		model: 'm',
		done: true,
		eval_count: 3,
	});
});

test('completion returns thinking and output of the generate endpoint', async () => {
	const { items, requests } = await execute(
		{ resource: 'completion', operation: 'generate', model: 'm', prompt: 'Hi', thinking: 'high' },
		{ model: 'm', done: true, response: 'Hello', thinking: 'Greet' },
	);

	assert.strictEqual(requests[0].url, 'http://ollama:11434/api/generate');
	assert.strictEqual(requests[0].body.think, 'high');
	assert.strictEqual(items[0].json.thinking, 'Greet');
	assert.strictEqual(items[0].json.output, 'Hello');
});

test('credential only sends an authorization header if there is an API key', async () => {
	const { OllamaNativeApi } = require('../dist/credentials/OllamaNativeApi.credentials');
	const { authenticate } = new OllamaNativeApi();

	const withKey = await authenticate({ apiKey: 'key' }, { url: '/' });
	assert.deepStrictEqual(withKey.headers.Authorization.split(' '), ['Bearer', 'key']);
	assert.strictEqual((await authenticate({ apiKey: '' }, { url: '/' })).headers, undefined);
});

test('node has a main input and output and no AI tool variant', () => {
	const { description } = new OllamaNative();

	assert.deepStrictEqual(description.inputs, ['main']);
	assert.deepStrictEqual(description.outputs, ['main']);
	assert.ok(!description.usableAsTool);
});

test('models can not be persistently changed', async () => {
	const { properties } = new OllamaNative().description;
	const operations = properties.find(
		(p) => p.name === 'operation' && p.displayOptions.show.resource.includes('model'),
	);
	assert.deepStrictEqual(
		operations.options.map(({ value }) => value),
		['get', 'getAll', 'getRunning', 'load', 'unload'],
	);

	// A crafted workflow may still request any operation
	const requests = [];
	for (const [resource, operation] of [
		...['copy', 'create', 'delete', 'pull', 'push', 'uploadBlob'].map((op) => ['model', op]),
		['web', '/../create'],
	]) {
		await assert.rejects(
			execute({ resource, operation, model: 'm' }, {}, requests),
			/Unknown operation/,
			`${resource} ${operation}`,
		);
	}
	assert.deepStrictEqual(requests, []);
});

test('loading and unloading a model only changes what is in memory', async () => {
	for (const [operation, keepAlive] of [
		['load', undefined],
		['unload', 0],
	]) {
		const { requests } = await execute({ resource: 'model', operation, model: 'm' }, {});
		assert.strictEqual(requests[0].url, 'http://ollama:11434/api/generate');
		assert.deepStrictEqual(requests[0].body, { model: 'm', stream: false, keep_alive: keepAlive });
	}
});
