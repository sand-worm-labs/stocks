// Where an agent connects to the Stocks MCP server. On a deployed site it is served at mcp.<the site's domain> (deployment/stack), so it is
// read from the site's own address; MCP_PUBLIC_URL says otherwise when it is somewhere else.
const LOCAL_CONNECTOR_URL = "http://localhost:4100/mcp";

export function getConnectorUrl() {
  if (process.env.MCP_PUBLIC_URL) return process.env.MCP_PUBLIC_URL;
  const site = process.env.APP_URL;
  if (!site) return LOCAL_CONNECTOR_URL;
  const { protocol, host } = new URL(site);
  return `${protocol}//mcp.${host.replace(/^www\./, "")}/mcp`;
}
