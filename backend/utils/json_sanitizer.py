"""
JSON Sanitizer for SSE (Server-Sent Events)

This module provides utilities to safely serialize JSON data for SSE streams,
handling encoding issues and special characters that can break JSON parsing.
"""
import json
from typing import Any, Dict


def sanitize_for_sse(data: Any) -> str:
    """
    Safely serialize data to JSON for SSE transmission.

    This function handles:
    1. Unicode characters (Chinese, emojis, etc.) using ensure_ascii=True
    2. Special characters that need escaping (newlines, quotes, etc.)
    3. Ensures proper JSON structure that won't break SSE format

    Args:
        data: Any JSON-serializable data (dict, list, str, etc.)

    Returns:
        A JSON string safe for SSE transmission

    Example:
        >>> sanitize_for_sse({"chunk": "你好", "modelId": "glm-4"})
        '{"chunk": "\\u4f60\\u597d", "modelId": "glm-4"}'
    """
    try:
        # Use ensure_ascii=True to escape all non-ASCII characters
        # This prevents encoding issues on Windows (GBK vs UTF-8)
        json_str = json.dumps(data, ensure_ascii=True, separators=(',', ':'))
        return json_str
    except (TypeError, ValueError) as e:
        # Fallback for unserializable data
        return json.dumps({
            "error": "Serialization error",
            "original_type": str(type(data)),
            "details": str(e)
        }, ensure_ascii=True)


def format_sse_event(event_type: str, data: Dict[str, Any], event_id: str = None) -> str:
    """
    Format a complete SSE event with proper JSON serialization.

    Args:
        event_type: The event type (e.g., "model:stream:chunk")
        data: The event payload (will be JSON-serialized)
        event_id: Optional event ID

    Returns:
        A properly formatted SSE event string

    Example:
        >>> format_sse_event("model:stream:chunk", {"chunk": "你好"}, "msg-001")
        'id: msg-001\\nevent: model:stream:chunk\\ndata: {"chunk": "\\u4f60\\u597d"}\\n\\n'
    """
    lines = []

    if event_id:
        lines.append(f"id: {event_id}")

    lines.append(f"event: {event_type}")

    # Sanitize JSON data
    json_data = sanitize_for_sse(data)
    lines.append(f"data: {json_data}")

    # SSE requires double newline at the end
    lines.append("")
    lines.append("")

    return "\n".join(lines)


def validate_json_string(json_str: str) -> bool:
    """
    Validate if a string is properly formatted JSON.

    Args:
        json_str: The JSON string to validate

    Returns:
        True if valid JSON, False otherwise
    """
    try:
        json.loads(json_str)
        return True
    except (json.JSONDecodeError, ValueError):
        return False
