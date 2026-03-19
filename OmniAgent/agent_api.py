"""
OmniAgent API Bridge
====================
FastAPI WebSocket server that bridges the React UI to the OmniAgent.
Instruments the ReAct agent execution to emit real-time events at each layer.

Start with:  uvicorn agent_api:app --port 8001
Requires:    services.py running on port 8000
"""

import asyncio
import json
import os
import sys
from contextlib import asynccontextmanager
from datetime import datetime, timedelta
from typing import Any

import uvicorn
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from mcp import ClientSession, StdioServerParameters
from mcp.client.stdio import stdio_client
from openai import AzureOpenAI

load_dotenv()

# ---------------------------------------------------------------------------
# Azure OpenAI client
# ---------------------------------------------------------------------------
ai_client = AzureOpenAI(
    api_key=os.getenv("AZURE_OPENAI_API_KEY"),
    api_version=os.getenv("AZURE_OPENAI_API_VERSION", "2024-12-01-preview"),
    azure_endpoint=os.getenv("AZURE_OPENAI_ENDPOINT"),
)
DEPLOYMENT = os.getenv("AZURE_OPENAI_DEPLOYMENT", "gpt-4o")

SYSTEM_PROMPT = f"""You are OmniAgent, a helpful multi-domain personal assistant.
You have access to tools for weather, currency conversion, member lookup,
flight search/booking, and movie search/booking.

Today's date is {datetime.now().strftime('%Y-%m-%d')}.
Tomorrow's date is {(datetime.now() + timedelta(days=1)).strftime('%Y-%m-%d')}.

When a user mentions "tomorrow", use tomorrow's date in YYYY-MM-DD format.

IMPORTANT REASONING INSTRUCTIONS:
1. Break down complex requests into sequential steps.
2. Always look up the member first if an email is provided.
3. Execute tool calls one domain at a time, then synthesize results.
4. When presenting options, format them clearly and ask before booking.
5. Think step by step and explain your reasoning.
"""

# ---------------------------------------------------------------------------
# App state (MCP session kept alive for app lifetime)
# ---------------------------------------------------------------------------
class AppState:
    mcp_session: ClientSession = None
    mcp_tools: list = []
    openai_tools: list = []

app_state = AppState()


@asynccontextmanager
async def lifespan(app: FastAPI):
    server_params = StdioServerParameters(
        command=sys.executable,
        args=["mcp_server.py"],
        cwd=os.path.dirname(os.path.abspath(__file__)),
    )
    try:
        async with stdio_client(server_params) as (read, write):
            async with ClientSession(read, write) as session:
                await session.initialize()
                tools_result = await session.list_tools()
                app_state.mcp_tools = tools_result.tools
                app_state.mcp_session = session
                app_state.openai_tools = [
                    {
                        "type": "function",
                        "function": {
                            "name": t.name,
                            "description": t.description or "",
                            "parameters": t.inputSchema if t.inputSchema else {
                                "type": "object", "properties": {}
                            },
                        },
                    }
                    for t in app_state.mcp_tools
                ]
                print(f"✅ MCP ready — tools: {[t.name for t in app_state.mcp_tools]}")
                yield
    except Exception as e:
        print(f"❌ MCP startup error: {e}")
        yield


app = FastAPI(title="OmniAgent API Bridge", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------
async def emit(ws: WebSocket, event_type: str, **data: Any):
    try:
        await ws.send_text(json.dumps({
            "type": event_type,
            "timestamp": datetime.now().isoformat(),
            **data,
        }))
    except Exception:
        pass


# ---------------------------------------------------------------------------
# REST endpoints
# ---------------------------------------------------------------------------
@app.get("/health")
async def health():
    return {
        "status": "ok",
        "mcp_ready": app_state.mcp_session is not None,
        "tools": [t.name for t in app_state.mcp_tools],
    }


@app.get("/tools")
async def list_tools():
    return [
        {"name": t.name, "description": t.description or "", "schema": t.inputSchema or {}}
        for t in app_state.mcp_tools
    ]


# ---------------------------------------------------------------------------
# WebSocket endpoint
# ---------------------------------------------------------------------------
@app.websocket("/ws")
async def websocket_endpoint(ws: WebSocket):
    await ws.accept()

    # Send tool list immediately on connect
    await emit(ws, "tools_loaded",
        tools=[
            {"name": t.name, "description": t.description or "", "schema": t.inputSchema or {}}
            for t in app_state.mcp_tools
        ]
    )

    messages = [{"role": "system", "content": SYSTEM_PROMPT}]

    try:
        while True:
            raw = await ws.receive_text()
            msg = json.loads(raw)
            if msg.get("type") == "user_input":
                user_text = msg.get("text", "").strip()
                if user_text:
                    await run_agent_turn(ws, messages, user_text)
    except WebSocketDisconnect:
        pass
    except Exception as e:
        await emit(ws, "error", layer="AGENT", message=str(e))


# ---------------------------------------------------------------------------
# Agent execution with event emission
# ---------------------------------------------------------------------------
async def run_agent_turn(ws: WebSocket, messages: list, user_text: str):
    # UI Layer ─ input received
    await emit(ws, "user_received",
        layer="UI",
        text=user_text,
        formatted_request={"role": "user", "content": user_text},
    )
    await asyncio.sleep(0.05)

    messages.append({"role": "user", "content": user_text})

    # Agent Layer ─ preparing LLM request
    await emit(ws, "llm_request",
        layer="AGENT",
        message_count=len(messages),
        latest_message=user_text,
        system_prompt_preview=SYSTEM_PROMPT[:300] + "...",
        tools_available=[t.name for t in app_state.mcp_tools],
        model=DEPLOYMENT,
        temperature=0.3,
    )
    await asyncio.sleep(0.1)

    step = 0
    while True:
        step += 1

        await emit(ws, "llm_thinking",
            layer="AGENT",
            step=step,
            status=f"Step {step}: Querying {DEPLOYMENT} with {len(messages)} messages...",
            message_count=len(messages),
        )

        try:
            response = ai_client.chat.completions.create(
                model=DEPLOYMENT,
                messages=messages,
                tools=app_state.openai_tools if app_state.openai_tools else None,
                temperature=0.3,
            )
        except Exception as e:
            await emit(ws, "error", layer="AGENT", message=f"LLM error: {e}")
            return

        choice = response.choices[0]
        message = choice.message

        await emit(ws, "llm_response_received",
            layer="AGENT",
            step=step,
            finish_reason=choice.finish_reason,
            has_tool_calls=bool(message.tool_calls),
            content_preview=(message.content or "")[:500],
            tool_calls_planned=[
                {"name": tc.function.name, "raw_args": tc.function.arguments}
                for tc in (message.tool_calls or [])
            ],
            usage={
                "prompt_tokens": response.usage.prompt_tokens if response.usage else 0,
                "completion_tokens": response.usage.completion_tokens if response.usage else 0,
            },
            reasoning=(
                f"Identified {len(message.tool_calls)} tool call(s) to execute."
                if message.tool_calls
                else "No more tool calls needed — generating final response."
            ),
        )
        await asyncio.sleep(0.05)

        if message.tool_calls:
            messages.append(message.model_dump())

            for tool_call in message.tool_calls:
                fn_name = tool_call.function.name
                fn_args = json.loads(tool_call.function.arguments)
                call_id = tool_call.id

                # Agent ─ tool selected
                await emit(ws, "tool_selected",
                    layer="AGENT",
                    tool=fn_name,
                    arguments=fn_args,
                    reasoning=f"Calling '{fn_name}' with: {json.dumps(fn_args)}",
                )
                await asyncio.sleep(0.05)

                # MCP Layer ─ JSON-RPC request formed
                jsonrpc_request = {
                    "jsonrpc": "2.0",
                    "id": call_id,
                    "method": "tools/call",
                    "params": {"name": fn_name, "arguments": fn_args},
                }
                tool_desc = next(
                    (t.description for t in app_state.mcp_tools if t.name == fn_name), ""
                )
                await emit(ws, "mcp_request",
                    layer="MCP",
                    tool=fn_name,
                    arguments=fn_args,
                    protocol="JSON-RPC 2.0",
                    transport="stdio",
                    tool_description=tool_desc,
                    request=jsonrpc_request,
                )
                await asyncio.sleep(0.05)

                # Service Layer ─ executing
                await emit(ws, "service_request",
                    layer="SERVICE",
                    tool=fn_name,
                    arguments=fn_args,
                    status="Dispatching to mock REST service (port 8000)...",
                )

                try:
                    result = await app_state.mcp_session.call_tool(fn_name, fn_args)
                    tool_result = result.content[0].text if result.content else "No result"

                    await emit(ws, "service_response",
                        layer="SERVICE",
                        tool=fn_name,
                        result=tool_result,
                        status="success",
                    )
                    await asyncio.sleep(0.05)

                    await emit(ws, "mcp_response",
                        layer="MCP",
                        tool=fn_name,
                        result=tool_result,
                        response={
                            "jsonrpc": "2.0",
                            "id": call_id,
                            "result": {
                                "content": [{"type": "text", "text": tool_result}],
                                "isError": False,
                            },
                        },
                    )
                    await asyncio.sleep(0.05)

                except Exception as e:
                    tool_result = f"Error calling {fn_name}: {e}"
                    await emit(ws, "tool_error",
                        layer="SERVICE",
                        tool=fn_name,
                        error=str(e),
                    )

                messages.append({
                    "role": "tool",
                    "tool_call_id": call_id,
                    "content": tool_result,
                })
        else:
            final_text = message.content or ""
            messages.append({"role": "assistant", "content": final_text})
            await emit(ws, "final_response",
                layer="AGENT",
                text=final_text,
                total_steps=step,
                total_messages=len(messages),
            )
            break


if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8001, reload=False)
