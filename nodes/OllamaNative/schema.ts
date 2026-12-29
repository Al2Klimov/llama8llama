import type { IDataObject } from 'n8n-workflow';
import { UserError } from 'n8n-workflow';

/** A field as stored by the graphical schema editor */
export interface SchemaField {
	name?: string;
	type?: string;
	description?: string;
	required?: boolean;
	nullable?: boolean;
	itemType?: string;
	arrayDepth?: number;
	definitionName?: string;
	allowedValues?: string | string[];
	additionalProperties?: boolean;
	properties?: { field?: SchemaField[] };
	constraints?: IDataObject;
}

export type Definitions = Map<string, SchemaField>;

export function toDefinitions(fields: SchemaField[] = []): Definitions {
	const definitions: Definitions = new Map();
	for (const field of fields) {
		const name = (field.name ?? '').trim();
		if (!name) throw new UserError('Every reusable definition needs a name');
		if (definitions.has(name)) throw new UserError(`Duplicate reusable definition "${name}"`);
		definitions.set(name, field);
	}
	return definitions;
}

function toEnumValue(value: string, type: string, path: string): string | number | boolean {
	if (type === 'number' || type === 'integer') {
		const parsed = Number(value);
		const valid = type === 'integer' ? Number.isInteger(parsed) : Number.isFinite(parsed);
		if (value.trim() === '' || !valid) {
			throw new UserError(`Allowed value "${value}" of "${path}" is not a valid ${type}`);
		}
		return parsed;
	}
	if (type === 'boolean') {
		if (value !== 'true' && value !== 'false') {
			throw new UserError(`Allowed value "${value}" of "${path}" must be "true" or "false"`);
		}
		return value === 'true';
	}
	return value;
}

function pick(source: IDataObject, keys: string[]): IDataObject {
	const result: IDataObject = {};
	for (const key of keys) {
		if (source[key] !== undefined && source[key] !== '') result[key] = source[key];
	}
	return result;
}

/** Schema of a single, non-array type */
function buildType(
	type: string,
	field: SchemaField,
	definitions: Definitions,
	path: string,
	seen: string[],
): IDataObject {
	if (type === 'reference') {
		const name = (field.definitionName ?? '').trim();
		const definition = definitions.get(name);
		if (!definition) throw new UserError(`"${path}" refers to unknown definition "${name}"`);
		if (seen.includes(name)) {
			throw new UserError(`Recursive definitions are not supported: ${[...seen, name].join(' → ')}`);
		}
		return buildSchema(definition, definitions, path, [...seen, name]);
	}

	if (type === 'object') {
		return buildObject(
			field.properties?.field,
			field.additionalProperties,
			definitions,
			path,
			seen,
		);
	}

	const schema: IDataObject = { type };
	const constraints = field.constraints ?? {};

	if (type === 'string') Object.assign(schema, pick(constraints, ['minLength', 'maxLength', 'pattern', 'format']));
	if (type === 'number' || type === 'integer') {
		Object.assign(schema, pick(constraints, ['minimum', 'maximum']));
	}

	const allowed = ([] as string[]).concat(field.allowedValues ?? []);
	if (allowed.length && type !== 'null') {
		schema.enum = allowed.map((value) => toEnumValue(value, type, path));
	}

	return schema;
}

export function buildObject(
	fields: SchemaField[] = [],
	additionalProperties: boolean | undefined,
	definitions: Definitions,
	path = 'root',
	seen: string[] = [],
): IDataObject {
	const properties = new Map<string, IDataObject>();
	const required: string[] = [];

	for (const field of fields) {
		const name = (field.name ?? '').trim();
		if (!name) throw new UserError(`Every property of "${path}" needs a name`);
		if (properties.has(name)) throw new UserError(`Duplicate property "${name}" in "${path}"`);
		properties.set(name, buildSchema(field, definitions, `${path}.${name}`, seen));
		if (field.required !== false) required.push(name);
	}

	// Object.fromEntries() keeps names like "__proto__" as ordinary properties
	const schema: IDataObject = {
		type: 'object',
		properties: Object.fromEntries(properties) as IDataObject,
		required,
	};
	if (!additionalProperties) schema.additionalProperties = false;
	return schema;
}

/** Converts a field of the graphical editor into JSON Schema */
export function buildSchema(
	field: SchemaField,
	definitions: Definitions,
	path = 'root',
	seen: string[] = [],
): IDataObject {
	const type = field.type ?? 'string';
	let schema: IDataObject;

	if (type === 'array') {
		schema = buildType(field.itemType ?? 'string', field, definitions, `${path}[]`, seen);
		const depth = Math.max(1, Math.floor(field.arrayDepth ?? 1));
		for (let level = 0; level < depth; level++) {
			schema = { type: 'array', items: schema };
		}
		Object.assign(schema, pick(field.constraints ?? {}, ['minItems', 'maxItems']));
	} else {
		schema = buildType(type, field, definitions, path, seen);
	}

	if (field.nullable && type !== 'null') {
		if (typeof schema.type === 'string') {
			schema.type = [schema.type, 'null'];
			if (Array.isArray(schema.enum)) schema.enum = [...schema.enum, null] as string[];
		} else {
			schema = { anyOf: [schema, { type: 'null' }] };
		}
	}

	if (field.description) schema.description = field.description;
	return schema;
}
