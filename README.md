# n8n-nodes-llama8llama

A native [n8n](https://n8n.io/) community node for the
[Ollama API](https://docs.ollama.com/api/introduction). Every setting is edited in the n8n UI,
and the model's thinking is returned separately from its answer. All requests are non-streaming.

## Installation

In n8n, open **Settings → Community Nodes → Install** and enter `n8n-nodes-llama8llama`.
See the [n8n documentation](https://docs.n8n.io/integrations/community-nodes/installation/).

On NixOS, check out this repository and add [package.nix](package.nix) to your configuration:

```nix
services.n8n.customNodes = [ (pkgs.callPackage /path/to/llama8llama/package.nix { }) ];
```

## Credentials

Create an **Ollama Native API** credential:

| Field    | Description                                                                     |
| -------- | ------------------------------------------------------------------------------- |
| Base URL | Your Ollama server, e.g. `http://localhost:11434`, or `https://ollama.com`      |
| API Key  | Only for [Ollama Cloud](https://docs.ollama.com/cloud) or authenticating proxies |

## Operations

| Resource   | Operations                                                                                       |
| ---------- | ------------------------------------------------------------------------------------------------ |
| Chat       | Send Message (system/user prompt, history, images, tools)                                        |
| Completion | Generate (also suffix, template, raw mode, context)                                              |
| Decision   | Answer Questions (System One models)                                                             |
| Embedding  | Create                                                                                           |
| Model      | Get, Get Many, Get Running, Load, Unload                                                         |
| Server     | Get Version, Get Cloud Usage, Get Cloud Balance                                                  |
| Web        | Search, Fetch                                                                                    |

For security reasons, the node can't persistently change anything on the Ollama server, so there
are no operations to create, copy, delete, pull or push models or to upload files.

Web search and fetch, cloud usage and cloud balance need the base URL `https://ollama.com`.

## Configuration

**Configuration Mode** is either _Simple_ (model, prompts, thinking, output format and the most
common parameters) or _Advanced_ (everything).

- **Model Parameters**: add only what you want to override, e.g. temperature, top P/K, context
  length, maximum output tokens, repeat penalty, stop sequences and seed. _Custom Parameters_
  covers model-specific ones.
- **Options**: keep alive, images, timeout and, in advanced mode, tools, message history,
  log probabilities, truncation, etc.
- **Thinking**: model default, enabled, disabled or a level. See
  [Ollama's thinking guide](https://docs.ollama.com/capabilities/thinking).

### Structured output

Set **Output Format** to one of:

- **Text**
- **JSON**: any valid JSON (also ask for JSON in the prompt)
- **Schema Editor**: add properties with name, type, description, required, nullable, allowed
  values and constraints. Objects and arrays can be nested; the editor offers 6 levels inline.
  To go deeper, or to reuse a type, add a **Reusable Definition** and select the type
  _Reusable Definition_ with its name. Recursive definitions are not supported.
- **JSON Schema (Raw)**: write the schema yourself

To turn an edited schema into raw JSON Schema, enable _Include Request in Output_ (advanced),
run the node once, copy `request.format` and switch to **JSON Schema (Raw)**.
Ollama's cloud currently doesn't support
[structured outputs](https://docs.ollama.com/capabilities/structured-outputs).

## Output

```json
{
  "thinking": "The user asks for...",
  "output": { "city": "Paris" },
  "model": "qwen3",
  "done": true,
  "done_reason": "stop",
  "total_duration": 5043500667,
  "prompt_eval_count": 26,
  "eval_count": 290
}
```

- `thinking` is `null` if thinking is disabled or the model returns none.
- `output` is text, or parsed JSON for structured formats. If parsing fails (usually because the
  output token limit was hit), it stays text and `output_parse_error` is set.
- All other fields of Ollama's response are passed through, and `tool_calls` if any.

## Example

1. Add a **Manual Trigger** and connect **Ollama Native** to it.
2. Select the credential, resource **Chat** and a model.
3. Set _User Prompt_ to `What is the capital of France?`.
4. Set _Output Format_ to **Schema Editor** and add the property `city` of type _String_.
5. Execute. The answer is in `{{ $json.output.city }}`.

## Development

```sh
npm ci
npm run lint
npm test
npm run dev # starts n8n with this node
```

Releases are published to npm with provenance by GitHub Actions when a version tag is pushed
(`npm run release`). See [publish.yml](.github/workflows/publish.yml) for the one-time setup.

## License

[MIT](LICENSE)
