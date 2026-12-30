import type { INodeProperties, INodePropertyOptions } from 'n8n-workflow';

/** Inline nesting depth of the schema editor; reusable definitions allow to go deeper */
export const SCHEMA_DEPTH = 6;

const TYPE_OPTIONS: INodePropertyOptions[] = [
	{ name: 'Array', value: 'array' },
	{ name: 'Boolean', value: 'boolean' },
	{ name: 'Integer', value: 'integer' },
	{ name: 'Null', value: 'null' },
	{ name: 'Number', value: 'number' },
	{ name: 'Object', value: 'object' },
	{ name: 'Reusable Definition', value: 'reference' },
	{ name: 'String', value: 'string' },
];

const ITEM_TYPE_OPTIONS = TYPE_OPTIONS.filter((option) => option.value !== 'array');

function schemaFields(
	depth: number,
	displayName: string,
	name: string,
	extra: Partial<INodeProperties> = {},
): INodeProperties {
	const values: INodeProperties[] = [
		{
			displayName: 'Name',
			name: 'name',
			type: 'string',
			default: '',
			placeholder: 'e.g. city',
		},
		{
			displayName: 'Type',
			name: 'type',
			type: 'options',
			noDataExpression: true,
			// At the deepest level, objects need a reusable definition
			options:
				depth > 1 ? TYPE_OPTIONS : TYPE_OPTIONS.filter((option) => option.value !== 'object'),
			default: 'string',
		},
		{
			displayName: 'Description',
			name: 'description',
			type: 'string',
			default: '',
		},
		{
			displayName: 'Required',
			name: 'required',
			type: 'boolean',
			default: true,
		},
		{
			displayName: 'Allow Null',
			name: 'nullable',
			type: 'boolean',
			default: false,
		},
		{
			displayName: 'Item Type',
			name: 'itemType',
			type: 'options',
			noDataExpression: true,
			options:
				depth > 1
					? ITEM_TYPE_OPTIONS
					: ITEM_TYPE_OPTIONS.filter((option) => option.value !== 'object'),
			default: 'string',
			displayOptions: { show: { type: ['array'] } },
		},
		{
			displayName: 'Array Depth',
			name: 'arrayDepth',
			type: 'number',
			typeOptions: { minValue: 1, numberPrecision: 0 },
			default: 1,
			description: '1 is a list of items, 2 is a list of lists, and so on',
			displayOptions: { show: { type: ['array'] } },
		},
		{
			displayName: 'Definition Name',
			name: 'definitionName',
			type: 'string',
			default: '',
			description:
				'Name of the reusable definition to use (for arrays: only if the item type is "Reusable Definition")',
			displayOptions: { show: { type: ['reference', 'array'] } },
		},
		{
			displayName: 'Allowed Values',
			name: 'allowedValues',
			type: 'string',
			typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Allowed Value' },
			default: [],
			description: 'Restrict the value (for arrays: every item) to these values (enum)',
			displayOptions: { show: { type: ['array', 'boolean', 'integer', 'number', 'string'] } },
		},
		{
			displayName: 'Constraints',
			name: 'constraints',
			type: 'collection',
			placeholder: 'Add Constraint',
			default: {},
			displayOptions: { show: { type: ['array', 'integer', 'number', 'string'] } },
			options: [
				{
					displayName: 'Format',
					name: 'format',
					type: 'string',
					default: '',
					placeholder: 'e.g. date-time',
				},
				{ displayName: 'Max Items', name: 'maxItems', type: 'number', default: 10 },
				{ displayName: 'Max Length', name: 'maxLength', type: 'number', default: 100 },
				{ displayName: 'Maximum', name: 'maximum', type: 'number', default: 100 },
				{ displayName: 'Min Items', name: 'minItems', type: 'number', default: 1 },
				{ displayName: 'Min Length', name: 'minLength', type: 'number', default: 1 },
				{ displayName: 'Minimum', name: 'minimum', type: 'number', default: 0 },
				{ displayName: 'Pattern', name: 'pattern', type: 'string', default: '' },
			],
		},
	];

	if (depth > 1) {
		values.push(
			schemaFields(depth - 1, 'Object Properties', 'properties', {
				description: 'Used if the type (or item type) is "Object"',
				displayOptions: { show: { type: ['object', 'array'] } },
			}),
			{
				displayName: 'Allow Additional Properties',
				name: 'additionalProperties',
				type: 'boolean',
				default: false,
				displayOptions: { show: { type: ['object', 'array'] } },
			},
		);
	}

	return {
		displayName,
		name,
		type: 'fixedCollection',
		typeOptions: { multipleValues: true, sortable: true },
		placeholder: 'Add Property',
		default: {},
		options: [{ displayName: 'Property', name: 'field', values }],
		...extra,
	};
}

const showFor = (resource: string[], operation?: string[]) => ({
	show: operation ? { resource, operation } : { resource },
});

const advanced = { show: { '/configurationMode': ['advanced'] } };

const stringList = (displayName: string, name: string, description: string): INodeProperties => ({
	displayName,
	name,
	type: 'string',
	typeOptions: { multipleValues: true },
	default: [],
	description,
});

/** Model parameters sent as the "options" object of the Ollama API */
const modelParameters: INodeProperties[] = [
	{
		displayName: 'Batch Size',
		name: 'num_batch',
		type: 'number',
		default: 512,
		displayOptions: advanced,
	},
	{
		displayName: 'Context Length',
		name: 'num_ctx',
		type: 'number',
		default: 4096,
		description: 'Size of the context window in tokens (num_ctx)',
	},
	{
		displayName: 'Custom Parameters',
		name: 'custom',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Parameter',
		default: {},
		description: 'Any other model-specific parameter',
		displayOptions: advanced,
		options: [
			{
				displayName: 'Parameter',
				name: 'parameter',
				values: [
					{ displayName: 'Name', name: 'name', type: 'string', default: '' },
					{
						displayName: 'Type',
						name: 'type',
						type: 'options',
						options: [
							{ name: 'Boolean', value: 'boolean' },
							{ name: 'Number', value: 'number' },
							{ name: 'String', value: 'string' },
						],
						default: 'number',
					},
					{ displayName: 'Value', name: 'value', type: 'string', default: '' },
				],
			},
		],
	},
	{
		displayName: 'Draft Predict Tokens',
		name: 'draft_num_predict',
		type: 'number',
		default: 4,
		description: 'Number of tokens to predict with a draft model',
		displayOptions: advanced,
	},
	{
		displayName: 'Frequency Penalty',
		name: 'frequency_penalty',
		type: 'number',
		typeOptions: { numberPrecision: 2 },
		default: 0,
		displayOptions: advanced,
	},
	{
		displayName: 'GPU Layers',
		name: 'num_gpu',
		type: 'number',
		default: -1,
		description: 'Number of layers to offload to the GPU, -1 decides automatically',
		displayOptions: advanced,
	},
	{
		displayName: 'Keep Tokens',
		name: 'num_keep',
		type: 'number',
		default: 4,
		description: 'Number of tokens of the initial prompt to keep when the context is shifted',
		displayOptions: advanced,
	},
	{
		displayName: 'Main GPU',
		name: 'main_gpu',
		type: 'number',
		default: 0,
		displayOptions: advanced,
	},
	{
		displayName: 'Maximum Output Tokens',
		name: 'num_predict',
		type: 'number',
		default: -1,
		description: 'Maximum number of tokens to generate (num_predict), -1 means unlimited',
	},
	{
		displayName: 'Min P',
		name: 'min_p',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 3 },
		default: 0,
		displayOptions: advanced,
	},
	{
		displayName: 'Presence Penalty',
		name: 'presence_penalty',
		type: 'number',
		typeOptions: { numberPrecision: 2 },
		default: 0,
		displayOptions: advanced,
	},
	{
		displayName: 'Repeat Last N',
		name: 'repeat_last_n',
		type: 'number',
		default: 64,
		description: 'How far back to look to prevent repetition, 0 disables, -1 uses the context length',
		displayOptions: advanced,
	},
	{
		displayName: 'Repeat Penalty',
		name: 'repeat_penalty',
		type: 'number',
		typeOptions: { numberPrecision: 2 },
		default: 1.1,
		displayOptions: advanced,
	},
	{
		displayName: 'Seed',
		name: 'seed',
		type: 'number',
		default: 42,
		displayOptions: advanced,
	},
	{
		...stringList(
			'Stop Sequences',
			'stop',
			'Generation stops at any of these. \\n, \\r and \\t are recognized.',
		),
		displayOptions: advanced,
	},
	{
		displayName: 'Temperature',
		name: 'temperature',
		type: 'number',
		typeOptions: { minValue: 0, numberPrecision: 2 },
		default: 0.8,
	},
	{
		displayName: 'Threads',
		name: 'num_thread',
		type: 'number',
		default: 0,
		description: 'Number of CPU threads, 0 decides automatically',
		displayOptions: advanced,
	},
	{
		displayName: 'Top K',
		name: 'top_k',
		type: 'number',
		default: 40,
		displayOptions: advanced,
	},
	{
		displayName: 'Top P',
		name: 'top_p',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 3 },
		default: 0.9,
		displayOptions: advanced,
	},
	{
		displayName: 'Typical P',
		name: 'typical_p',
		type: 'number',
		typeOptions: { minValue: 0, maxValue: 1, numberPrecision: 3 },
		default: 1,
		displayOptions: advanced,
	},
	{
		displayName: 'Use Memory Mapping',
		name: 'use_mmap',
		type: 'boolean',
		default: true,
		displayOptions: advanced,
	},
];

const messageFields = (name: string, displayName: string): INodeProperties => ({
	displayName,
	name,
	type: 'fixedCollection',
	typeOptions: { multipleValues: true, sortable: true },
	placeholder: 'Add Message',
	default: {},
	options: [
		{
			displayName: 'Message',
			name: 'message',
			values: [
				{
					displayName: 'Role',
					name: 'role',
					type: 'options',
					options: [
						{ name: 'Assistant', value: 'assistant' },
						{ name: 'System', value: 'system' },
						{ name: 'Tool', value: 'tool' },
						{ name: 'User', value: 'user' },
					],
					default: 'user',
				},
				{
					displayName: 'Content',
					name: 'content',
					type: 'string',
					typeOptions: { rows: 2 },
					default: '',
				},
				{
					displayName: 'Tool Name',
					name: 'tool_name',
					type: 'string',
					default: '',
					displayOptions: { show: { role: ['tool'] } },
				},
			],
		},
	],
});

const generation = showFor(['chat', 'completion']);
const inference = showFor(['chat', 'completion', 'embedding']);
const schemaMode = { resource: ['chat', 'completion'], outputFormat: ['schema'] };

export const properties: INodeProperties[] = [
	{
		displayName: 'Resource',
		name: 'resource',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Chat', value: 'chat' },
			{ name: 'Completion', value: 'completion' },
			{ name: 'Decision', value: 'decision' },
			{ name: 'Embedding', value: 'embedding' },
			{ name: 'Model', value: 'model' },
			{ name: 'Server', value: 'server' },
			{ name: 'Web', value: 'web' },
		],
		default: 'chat',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['chat']),
		options: [{ name: 'Send Message', value: 'send', action: 'Send a chat message' }],
		default: 'send',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['completion']),
		options: [{ name: 'Generate', value: 'generate', action: 'Generate a completion' }],
		default: 'generate',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['decision']),
		options: [
			{ name: 'Answer Questions', value: 'answer', action: 'Answer typed questions' },
		],
		default: 'answer',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['embedding']),
		options: [{ name: 'Create', value: 'create', action: 'Create embeddings' }],
		default: 'create',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['model']),
		options: [
			{ name: 'Get', value: 'get', action: 'Get model information' },
			{ name: 'Get Many', value: 'getAll', action: 'Get many models' },
			{ name: 'Get Running', value: 'getRunning', action: 'Get running models' },
			{ name: 'Load', value: 'load', action: 'Load a model into memory' },
			{ name: 'Unload', value: 'unload', action: 'Unload a model from memory' },
		],
		default: 'getAll',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['server']),
		options: [
			{ name: 'Get Cloud Balance', value: 'getBalance', action: 'Get cloud balance' },
			{ name: 'Get Cloud Usage', value: 'getUsage', action: 'Get cloud usage' },
			{ name: 'Get Version', value: 'getVersion', action: 'Get server version' },
		],
		default: 'getVersion',
	},
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: showFor(['web']),
		options: [
			{ name: 'Fetch', value: 'fetch', action: 'Fetch a web page' },
			{ name: 'Search', value: 'search', action: 'Search the web' },
		],
		default: 'search',
	},
	{
		displayName: 'Configuration Mode',
		name: 'configurationMode',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Simple', value: 'simple', description: 'Only the most common settings' },
			{ name: 'Advanced', value: 'advanced', description: 'All settings and parameters' },
		],
		default: 'simple',
		displayOptions: inference,
	},
	{
		displayName: 'Model',
		name: 'model',
		type: 'resourceLocator',
		default: { mode: 'list', value: '' },
		required: true,
		modes: [
			{
				displayName: 'From List',
				name: 'list',
				type: 'list',
				typeOptions: { searchListMethod: 'searchModels', searchable: true },
			},
			{ displayName: 'By Name', name: 'id', type: 'string', placeholder: 'e.g. llama3.2' },
		],
		displayOptions: {
			show: { resource: ['chat', 'completion', 'decision', 'embedding', 'model'] },
			hide: { operation: ['getAll', 'getRunning'] },
		},
	},
	{
		displayName: 'System Prompt',
		name: 'systemPrompt',
		type: 'string',
		typeOptions: { rows: 3 },
		default: '',
		displayOptions: generation,
	},
	{
		displayName: 'User Prompt',
		name: 'prompt',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		displayOptions: generation,
	},
	{
		displayName: 'Thinking',
		name: 'thinking',
		type: 'options',
		options: [
			{ name: 'Custom Level', value: 'custom' },
			{ name: 'Disabled', value: 'disabled' },
			{ name: 'Enabled', value: 'enabled' },
			{ name: 'Level: High', value: 'high' },
			{ name: 'Level: Low', value: 'low' },
			{ name: 'Level: Max', value: 'max' },
			{ name: 'Level: Medium', value: 'medium' },
			{ name: 'Model Default', value: 'default' },
		],
		default: 'default',
		description: 'Whether the model should think before responding. Levels depend on the model.',
		displayOptions: generation,
	},
	{
		displayName: 'Custom Thinking Level',
		name: 'thinkingLevel',
		type: 'string',
		default: '',
		displayOptions: { show: { resource: ['chat', 'completion'], thinking: ['custom'] } },
	},
	{
		displayName: 'Output Format',
		name: 'outputFormat',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'JSON', value: 'json', description: 'Any valid JSON' },
			{ name: 'JSON Schema (Raw)', value: 'rawSchema', description: 'Write JSON Schema' },
			{ name: 'Schema Editor', value: 'schema', description: 'Build the schema graphically' },
			{ name: 'Text', value: 'text' },
		],
		default: 'text',
		displayOptions: generation,
	},
	{
		displayName: 'Root Type',
		name: 'rootType',
		type: 'options',
		noDataExpression: true,
		options: [
			{ name: 'Array', value: 'array' },
			{ name: 'Object', value: 'object' },
		],
		default: 'object',
		displayOptions: { show: schemaMode },
	},
	{
		displayName: 'Item Type',
		name: 'rootItemType',
		type: 'options',
		noDataExpression: true,
		options: ITEM_TYPE_OPTIONS,
		default: 'object',
		displayOptions: { show: { ...schemaMode, rootType: ['array'] } },
	},
	{
		displayName: 'Item Definition Name',
		name: 'rootDefinitionName',
		type: 'string',
		default: '',
		displayOptions: {
			show: { ...schemaMode, rootType: ['array'], rootItemType: ['reference'] },
		},
	},
	schemaFields(SCHEMA_DEPTH, 'Schema Properties', 'schemaProperties', {
		displayOptions: { show: schemaMode },
	}),
	schemaFields(SCHEMA_DEPTH, 'Reusable Definitions', 'schemaDefinitions', {
		placeholder: 'Add Definition',
		description:
			'Named types which properties can refer to, allowing to reuse them and to nest deeper',
		displayOptions: { show: schemaMode },
	}),
	{
		displayName: 'Allow Additional Properties',
		name: 'rootAdditionalProperties',
		type: 'boolean',
		default: false,
		displayOptions: { show: schemaMode },
	},
	{
		displayName: 'JSON Schema',
		name: 'jsonSchema',
		type: 'json',
		default:
			'{\n  "type": "object",\n  "properties": {\n    "answer": { "type": "string" }\n  },\n  "required": ["answer"]\n}',
		displayOptions: { show: { resource: ['chat', 'completion'], outputFormat: ['rawSchema'] } },
	},
	{
		displayName: 'Input',
		name: 'input',
		type: 'string',
		typeOptions: { multipleValues: true, multipleValueButtonText: 'Add Input' },
		default: [],
		required: true,
		description: 'Texts to embed. An expression may return an array of strings.',
		displayOptions: showFor(['embedding']),
	},
	{
		displayName: 'Model Parameters',
		name: 'modelParameters',
		type: 'collection',
		placeholder: 'Add Parameter',
		default: {},
		displayOptions: inference,
		options: modelParameters,
	},
	{
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: inference,
		options: [
			{
				displayName: 'Dimensions',
				name: 'dimensions',
				type: 'number',
				default: 768,
				displayOptions: { show: { '/resource': ['embedding'] } },
			},
			{
				displayName: 'Images (Binary Fields)',
				name: 'images',
				type: 'string',
				default: 'data',
				description: 'Comma-separated names of input binary fields to send to a vision model',
				displayOptions: { show: { '/resource': ['chat', 'completion'] } },
			},
			{
				displayName: 'Include Request in Output',
				name: 'includeRequest',
				type: 'boolean',
				default: true,
				description:
					'Whether to add the request sent to Ollama, including the generated JSON Schema, to the output',
				displayOptions: advanced,
			},
			{
				displayName: 'Keep Alive',
				name: 'keep_alive',
				type: 'string',
				default: '5m',
				description:
					'How long the model stays loaded, e.g. 10m or a number of seconds. 0 unloads it, -1 keeps it loaded.',
			},
			{
				displayName: 'Log Probabilities',
				name: 'logprobs',
				type: 'boolean',
				default: true,
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['chat', 'completion'] } },
			},
			{
				displayName: 'Message History (JSON)',
				name: 'historyJson',
				type: 'json',
				default: '[]',
				description:
					'Array of earlier messages, usually an expression. Added before the previous messages.',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['chat'] } },
			},
			{
				displayName: 'Parse JSON Output',
				name: 'parseJson',
				type: 'boolean',
				default: true,
				description: 'Whether to return structured output as object instead of text',
				displayOptions: { show: { '/resource': ['chat', 'completion'] } },
			},
			{
				...messageFields('previousMessages', 'Previous Messages'),
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['chat'] } },
			},
			{
				displayName: 'Raw Mode',
				name: 'raw',
				type: 'boolean',
				default: true,
				description: 'Whether to send the prompt without applying a template',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['completion'] } },
			},
			{
				displayName: 'Shift Context',
				name: 'shift',
				type: 'boolean',
				default: true,
				description: 'Whether to drop old content instead of failing when the context is full',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['chat', 'completion'] } },
			},
			{
				displayName: 'Suffix',
				name: 'suffix',
				type: 'string',
				default: '',
				description: 'Text after the generated text, for fill-in-the-middle models',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['completion'] } },
			},
			{
				displayName: 'Template',
				name: 'template',
				type: 'string',
				typeOptions: { rows: 3 },
				default: '',
				description: 'Overrides the prompt template of the model',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['completion'] } },
			},
			{
				displayName: 'Timeout (Seconds)',
				name: 'timeout',
				type: 'number',
				typeOptions: { minValue: 1 },
				default: 600,
			},
			{
				displayName: 'Tools',
				name: 'tools',
				type: 'fixedCollection',
				typeOptions: { multipleValues: true },
				placeholder: 'Add Tool',
				default: {},
				description: 'Functions the model may ask to call. The calls are returned in "tool_calls".',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['chat'] } },
				options: [
					{
						displayName: 'Tool',
						name: 'tool',
						values: [
							{ displayName: 'Name', name: 'name', type: 'string', default: '' },
							{ displayName: 'Description', name: 'description', type: 'string', default: '' },
							schemaFields(3, 'Parameters', 'properties'),
						],
					},
				],
			},
			{
				displayName: 'Top Log Probabilities',
				name: 'top_logprobs',
				type: 'number',
				typeOptions: { minValue: 0, maxValue: 20 },
				default: 0,
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['chat', 'completion'] } },
			},
			{
				displayName: 'Truncate',
				name: 'truncate',
				type: 'boolean',
				default: true,
				description: 'Whether to truncate input which exceeds the context length',
				displayOptions: advanced,
			},
			{
				displayName: 'Use Context',
				name: 'context',
				type: 'json',
				default: '[]',
				description: 'The "context" array of an earlier completion',
				displayOptions: { show: { '/configurationMode': ['advanced'], '/resource': ['completion'] } },
			},
		],
	},

	// Decision
	{
		displayName: 'State',
		name: 'state',
		type: 'string',
		typeOptions: { rows: 4 },
		default: '',
		required: true,
		description: 'The text the questions are about',
		displayOptions: showFor(['decision']),
	},
	{
		displayName: 'Questions',
		name: 'questions',
		type: 'fixedCollection',
		typeOptions: { multipleValues: true },
		placeholder: 'Add Question',
		default: {},
		displayOptions: showFor(['decision']),
		options: [
			{
				displayName: 'Question',
				name: 'question',
				values: [
					{
						displayName: 'Description of No',
						name: 'falseDescription',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Description of Yes',
						name: 'trueDescription',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Instructions',
						name: 'instructions',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Name',
						name: 'name',
						type: 'string',
						default: '',
					},
					{
						displayName: 'Type',
						name: 'type',
						type: 'options',
						options: [
							{
								name: 'Choice',
								value: 'choice',
							},
							{
								name: 'Score',
								value: 'score',
							},
							{
								name: 'Yes/No',
								value: 'noul',
							},
						],
						default: 'choice',
					},
			],
			},
		],
	},
	{
		displayName: 'Decision Options',
		name: 'decisionOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(['decision']),
		options: [
			{ displayName: 'Images (Binary Fields)', name: 'images', type: 'string', default: 'data' },
			{ displayName: 'Keep Alive', name: 'keep_alive', type: 'string', default: '5m' },
		],
	},

	// Model
	{
		displayName: 'Additional Fields',
		name: 'modelFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: showFor(['model'], ['get', 'load']),
		options: [
			{
				displayName: 'Keep Alive',
				name: 'keep_alive',
				type: 'string',
				default: '5m',
				displayOptions: { show: { '/operation': ['load'] } },
			},
			{
				displayName: 'Verbose',
				name: 'verbose',
				type: 'boolean',
				default: true,
				displayOptions: { show: { '/operation': ['get'] } },
			},
		],
	},

	// Web and server
	{
		displayName: 'Query',
		name: 'query',
		type: 'string',
		default: '',
		required: true,
		description: 'Requires the credential base URL https://ollama.com',
		displayOptions: showFor(['web'], ['search']),
	},
	{
		displayName: 'Max Results',
		name: 'maxResults',
		type: 'number',
		typeOptions: { minValue: 1 },
		default: 5,
		displayOptions: showFor(['web'], ['search']),
	},
	{
		displayName: 'URL',
		name: 'url',
		type: 'string',
		default: '',
		required: true,
		description: 'Requires the credential base URL https://ollama.com',
		displayOptions: showFor(['web'], ['fetch']),
	},
	{
		displayName: 'Usage Options',
		name: 'usageOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: showFor(['server'], ['getUsage']),
		options: [
			{
				displayName: 'Group By',
				name: 'group_by',
				type: 'options',
				options: [{ name: 'Model', value: 'model' }],
				default: 'model',
			},
			{
				displayName: 'Range',
				name: 'range',
				type: 'options',
				options: [
					{ name: '24 Hours', value: '24h' },
					{ name: '30 Days', value: '30d' },
					{ name: '7 Days', value: '7d' },
				],
				default: '7d',
			},
			{
				displayName: 'Scope',
				name: 'scope',
				type: 'options',
				options: [
					{ name: 'Self', value: 'self' },
					{ name: 'Team', value: 'team' },
				],
				default: 'self',
			},
		],
	},
];
