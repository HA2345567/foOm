use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc, Mutex,
};
use std::thread::{self, JoinHandle};
use std::time::Duration;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct McpServerStatus {
    pub enabled: bool,
    pub endpoint: Option<String>,
    pub port: Option<u16>,
}

struct RunningMcpServer {
    shutdown: Arc<AtomicBool>,
    port: u16,
    handle: Option<JoinHandle<()>>,
}

pub struct LocalMcpServerState {
    inner: Mutex<Option<RunningMcpServer>>,
}

impl Default for LocalMcpServerState {
    fn default() -> Self {
        Self {
            inner: Mutex::new(None),
        }
    }
}

impl LocalMcpServerState {
    pub fn status(&self) -> McpServerStatus {
        let guard = self.inner.lock().expect("mcp state lock poisoned");
        match guard.as_ref() {
            Some(srv) => McpServerStatus {
                enabled: true,
                endpoint: Some(format!("http://127.0.0.1:{}/mcp", srv.port)),
                port: Some(srv.port),
            },
            None => McpServerStatus {
                enabled: false,
                endpoint: None,
                port: None,
            },
        }
    }

    pub fn set_enabled(
        &self,
        enabled: bool,
        requested_port: Option<u16>,
    ) -> Result<McpServerStatus, String> {
        let mut guard = self.inner.lock().expect("mcp state lock poisoned");
        if !enabled {
            if let Some(mut srv) = guard.take() {
                srv.shutdown.store(true, Ordering::SeqCst);
                let _ = TcpStream::connect_timeout(
                    &SocketAddr::from(([127, 0, 0, 1], srv.port)),
                    Duration::from_millis(100),
                );
                if let Some(handle) = srv.handle.take() {
                    let _ = handle.join();
                }
            }
            return Ok(McpServerStatus {
                enabled: false,
                endpoint: None,
                port: None,
            });
        }

        if let Some(srv) = guard.as_ref() {
            return Ok(McpServerStatus {
                enabled: true,
                endpoint: Some(format!("http://127.0.0.1:{}/mcp", srv.port)),
                port: Some(srv.port),
            });
        }

        let bind_port = requested_port.unwrap_or(0);
        let listener = TcpListener::bind(("127.0.0.1", bind_port)).map_err(|e| {
            format!("Failed to bind local MCP server on 127.0.0.1:{bind_port}: {e}")
        })?;
        listener
            .set_nonblocking(true)
            .map_err(|e| format!("Failed to configure nonblocking MCP listener: {e}"))?;
        let actual_port = listener
            .local_addr()
            .map_err(|e| format!("Failed to resolve MCP listener port: {e}"))?
            .port();

        let shutdown = Arc::new(AtomicBool::new(false));
        let shutdown_flag = Arc::clone(&shutdown);
        let handle = thread::spawn(move || {
            while !shutdown_flag.load(Ordering::SeqCst) {
                match listener.accept() {
                    Ok((stream, _addr)) => {
                        if shutdown_flag.load(Ordering::SeqCst) {
                            break;
                        }
                        let _ = handle_http_connection(stream);
                    }
                    Err(ref err) if err.kind() == std::io::ErrorKind::WouldBlock => {
                        thread::sleep(Duration::from_millis(25));
                    }
                    Err(_) => break,
                }
            }
        });

        *guard = Some(RunningMcpServer {
            shutdown,
            port: actual_port,
            handle: Some(handle),
        });

        Ok(McpServerStatus {
            enabled: true,
            endpoint: Some(format!("http://127.0.0.1:{actual_port}/mcp")),
            port: Some(actual_port),
        })
    }

    pub fn shutdown(&self) {
        let _ = self.set_enabled(false, None);
    }
}

pub fn handle_mcp_json_rpc(request: &Value) -> Value {
    let id = request.get("id").cloned().unwrap_or(Value::Null);
    let method = request
        .get("method")
        .and_then(|v| v.as_str())
        .unwrap_or_default();

    match method {
        "initialize" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "protocolVersion": "2024-11-05",
                "capabilities": { "tools": {} },
                "serverInfo": {
                    "name": "foOm-local-mcp",
                    "version": env!("CARGO_PKG_VERSION")
                }
            }
        }),
        "notifications/initialized" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {}
        }),
        "tools/list" => json!({
            "jsonrpc": "2.0",
            "id": id,
            "result": {
                "tools": [
                    {
                        "name": "list_recordings",
                        "description": "List saved local recordings in the foOm studio database.",
                        "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
                    },
                    {
                        "name": "get_project_document",
                        "description": "Read a validated project document by recording ID.",
                        "inputSchema": {
                            "type": "object",
                            "properties": { "id": { "type": "string" } },
                            "required": ["id"],
                            "additionalProperties": false
                        }
                    },
                    {
                        "name": "get_capture_capabilities",
                        "description": "Inspect supported capture backend capabilities on this OS.",
                        "inputSchema": { "type": "object", "properties": {}, "additionalProperties": false }
                    }
                ]
            }
        }),
        "tools/call" => {
            let params = request.get("params").and_then(|v| v.as_object());
            let tool_name = params
                .and_then(|p| p.get("name"))
                .and_then(|v| v.as_str())
                .unwrap_or_default();
            let args = params
                .and_then(|p| p.get("arguments"))
                .cloned()
                .unwrap_or_else(|| json!({}));

            match dispatch_validated_tool(tool_name, &args) {
                Ok(payload) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "result": {
                        "content": [{
                            "type": "text",
                            "text": serde_json::to_string_pretty(&payload).unwrap_or_else(|_| "{}".to_string())
                        }]
                    }
                }),
                Err((code, message)) => json!({
                    "jsonrpc": "2.0",
                    "id": id,
                    "error": { "code": code, "message": message }
                }),
            }
        }
        _ => json!({
            "jsonrpc": "2.0",
            "id": id,
            "error": { "code": -32601, "message": format!("Method not found: {method}") }
        }),
    }
}

fn dispatch_validated_tool(name: &str, args: &Value) -> Result<Value, (i64, String)> {
    match name {
        "list_recordings" => {
            let recordings = super::get_recordings()
                .map_err(|e| (-32000, format!("Failed to list recordings: {e}")))?;
            serde_json::to_value(recordings)
                .map_err(|e| (-32000, format!("Failed to serialize recordings: {e}")))
        }
        "get_project_document" => {
            let id = args
                .get("id")
                .and_then(|v| v.as_str())
                .map(str::trim)
                .filter(|s| !s.is_empty())
                .ok_or_else(|| (-32602, "Missing required string parameter: id".to_string()))?;
            let doc = rust_core::db::get_project_document(id)
                .map_err(|e| (-32000, format!("Failed to read project document: {e}")))?;
            serde_json::to_value(doc)
                .map_err(|e| (-32000, format!("Failed to serialize project document: {e}")))
        }
        "get_capture_capabilities" => {
            let caps = super::get_capture_capabilities();
            serde_json::to_value(caps).map_err(|e| {
                (
                    -32000,
                    format!("Failed to serialize capture capabilities: {e}"),
                )
            })
        }
        _ => Err((-32602, format!("Unknown MCP tool: {name}"))),
    }
}

fn handle_http_connection(mut stream: TcpStream) -> std::io::Result<()> {
    let _ = stream.set_read_timeout(Some(Duration::from_secs(2)));
    let mut reader = BufReader::new(stream.try_clone()?);
    let mut request_line = String::new();
    if reader.read_line(&mut request_line)? == 0 {
        return Ok(());
    }

    let mut content_length = 0usize;
    loop {
        let mut header = String::new();
        let read = reader.read_line(&mut header)?;
        if read == 0 || header == "\r\n" || header == "\n" {
            break;
        }
        if let Some((k, v)) = header.split_once(':') {
            if k.trim().eq_ignore_ascii_case("content-length") {
                content_length = v.trim().parse::<usize>().unwrap_or(0).min(1024 * 1024);
            }
        }
    }

    let mut body = vec![0u8; content_length];
    if content_length > 0 {
        reader.read_exact(&mut body)?;
    }

    let response_json = match serde_json::from_slice::<Value>(&body) {
        Ok(req) => handle_mcp_json_rpc(&req),
        Err(err) => json!({
            "jsonrpc": "2.0",
            "id": null,
            "error": { "code": -32700, "message": format!("Parse error: {err}") }
        }),
    };

    let response_bytes = serde_json::to_vec(&response_json).unwrap_or_else(|_| b"{}".to_vec());
    let header = format!(
        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
        response_bytes.len()
    );
    stream.write_all(header.as_bytes())?;
    stream.write_all(&response_bytes)?;
    stream.flush()
}

#[tauri::command]
pub fn get_mcp_server_status(state: tauri::State<'_, LocalMcpServerState>) -> McpServerStatus {
    state.status()
}

#[tauri::command]
pub fn set_mcp_server_enabled(
    state: tauri::State<'_, LocalMcpServerState>,
    enabled: bool,
    port: Option<u16>,
) -> Result<McpServerStatus, String> {
    state.set_enabled(enabled, port)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn mcp_initialize_and_tools_list_return_valid_jsonrpc() {
        let init = handle_mcp_json_rpc(&json!({
            "jsonrpc": "2.0",
            "id": 1,
            "method": "initialize"
        }));
        assert_eq!(init["result"]["serverInfo"]["name"], "foOm-local-mcp");

        let tools = handle_mcp_json_rpc(&json!({
            "jsonrpc": "2.0",
            "id": 2,
            "method": "tools/list"
        }));
        let list = tools["result"]["tools"].as_array().expect("tools array");
        assert!(list.iter().any(|t| t["name"] == "list_recordings"));
        assert!(list.iter().any(|t| t["name"] == "get_project_document"));
        assert!(list.iter().any(|t| t["name"] == "get_capture_capabilities"));
    }

    #[test]
    fn mcp_server_is_opt_in_and_binds_loopback_only() {
        let state = LocalMcpServerState::default();
        assert!(!state.status().enabled);

        let started = state.set_enabled(true, None).expect("start loopback mcp");
        assert!(started.enabled);
        assert!(started
            .endpoint
            .as_deref()
            .unwrap_or_default()
            .starts_with("http://127.0.0.1:"));

        let stopped = state.set_enabled(false, None).expect("stop loopback mcp");
        assert!(!stopped.enabled);
    }
}
