from pydantic import BaseModel

KEPT_KEYWORDS = ("type", "description", "enum")
NULL = {"type": "null"}


def portable_schema(model: type[BaseModel]) -> dict:
    return _portable(model.model_json_schema())


def _portable(node: dict) -> dict:
    if "$ref" in node:
        return {"$ref": node["$ref"]}
    result = {key: node[key] for key in KEPT_KEYWORDS if key in node}
    if "const" in node:
        result["enum"] = [node["const"]]
    branches = node.get("anyOf") or node.get("oneOf")
    if branches:
        result.pop("type", None)
        result["anyOf"] = [_portable(branch) for branch in branches]
    if "items" in node:
        result["items"] = _portable(node["items"])
    if node.get("type") == "object":
        properties = node.get("properties", {})
        result["properties"] = {
            name: _portable(value) for name, value in properties.items()
        }
        result["required"] = list(properties)
        result["additionalProperties"] = False
    if "$defs" in node:
        result["$defs"] = {
            name: _portable(value) for name, value in node["$defs"].items()
        }
    return result


def count_unions(node: dict) -> int:
    children = [
        *node.get("properties", {}).values(),
        *node.get("$defs", {}).values(),
        *node.get("anyOf", []),
    ]
    if "items" in node:
        children.append(node["items"])
    return ("anyOf" in node) + sum(count_unions(child) for child in children)


def _is_nullable_text(node: dict) -> bool:
    branches = node.get("anyOf", [])
    texts = [branch for branch in branches if branch != NULL]
    return (
        len(branches) == 2
        and len(texts) == 1
        and texts[0].get("type") == "string"
        and "enum" not in texts[0]
    )


def without_nullable_texts(node: dict) -> dict:
    if _is_nullable_text(node):
        return {
            **{key: value for key, value in node.items() if key != "anyOf"},
            "type": "string",
        }
    result = dict(node)
    for key in ("properties", "$defs"):
        if key in node:
            result[key] = {
                name: without_nullable_texts(value) for name, value in node[key].items()
            }
    if "items" in node:
        result["items"] = without_nullable_texts(node["items"])
    if "anyOf" in node:
        result["anyOf"] = [without_nullable_texts(branch) for branch in node["anyOf"]]
    return result


def blank_texts_to_null(value: object, node: dict, definitions: dict) -> object:
    if "$ref" in node:
        node = definitions[node["$ref"].removeprefix("#/$defs/")]
    if _is_nullable_text(node):
        return None if isinstance(value, str) and not value.strip() else value
    branches = [branch for branch in node.get("anyOf", []) if branch != NULL]
    if len(branches) == 1:
        return blank_texts_to_null(value, branches[0], definitions)
    if isinstance(value, dict):
        properties = node.get("properties", {})
        return {
            name: blank_texts_to_null(item, properties.get(name, {}), definitions)
            for name, item in value.items()
        }
    if isinstance(value, list):
        items = node.get("items", {})
        return [blank_texts_to_null(item, items, definitions) for item in value]
    return value
