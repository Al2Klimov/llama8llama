import type {
	IAuthenticate,
	ICredentialTestRequest,
	ICredentialType,
	Icon,
	INodeProperties,
} from 'n8n-workflow';

export class OllamaNativeApi implements ICredentialType {
	name = 'ollamaNativeApi';

	displayName = 'Ollama Native API';

	icon: Icon = {
		light: 'file:../nodes/OllamaNative/ollamaNative.svg',
		dark: 'file:../nodes/OllamaNative/ollamaNative.dark.svg',
	};

	documentationUrl = 'https://github.com/Al2Klimov/llama8llama#credentials';

	properties: INodeProperties[] = [
		{
			displayName: 'Base URL',
			name: 'baseUrl',
			type: 'string',
			default: 'http://localhost:11434',
			required: true,
			placeholder: 'http://localhost:11434',
			description: 'URL of the Ollama server, or https://ollama.com for Ollama Cloud',
		},
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			default: '',
			description: 'Only required for Ollama Cloud or an authenticating proxy',
		},
	];

	authenticate: IAuthenticate = async (credentials, requestOptions) => {
		if (credentials.apiKey) {
			requestOptions.headers = {
				...requestOptions.headers,
				Authorization: ['Bearer', String(credentials.apiKey)].join(' '),
			};
		}
		return requestOptions;
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: '={{$credentials.baseUrl.replace(/\\/+$/, "")}}',
			url: '/api/tags',
		},
	};
}
