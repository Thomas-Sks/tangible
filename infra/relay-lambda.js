// WebSocket pairing relay (same protocol as packages/source-phone/server/local-signaling.ts). Forwards only signalling, never video.
// Table: pk "room#R" / sk connectionId for members, pk "conn#ID" / sk "-" to find a connection's room. All reads are strongly consistent.
const { DynamoDBClient, PutItemCommand, QueryCommand, DeleteItemCommand, GetItemCommand } = require("@aws-sdk/client-dynamodb")
const { ApiGatewayManagementApiClient, PostToConnectionCommand } = require("@aws-sdk/client-apigatewaymanagementapi")
const db = new DynamoDBClient({})
const T = process.env.TABLE
const ok = { statusCode: 200 }
const S = (v) => ({ S: v })
const ttl = () => ({ N: String(Math.floor(Date.now() / 1000) + 7200) })
const peers = async (room) => (await db.send(new QueryCommand({ TableName: T, ConsistentRead: true, KeyConditionExpression: "pk = :p", ExpressionAttributeValues: { ":p": S("room#" + room) } }))).Items || []
const roomOf = async (id) => (await db.send(new GetItemCommand({ TableName: T, ConsistentRead: true, Key: { pk: S("conn#" + id), sk: S("-") } }))).Item?.room?.S
exports.handler = async (e) => {
  const c = e.requestContext, id = c.connectionId, route = c.routeKey
  const api = new ApiGatewayManagementApiClient({ endpoint: `https://${c.domainName}/${c.stage}` })
  const post = (to, m) => api.send(new PostToConnectionCommand({ ConnectionId: to, Data: JSON.stringify(m) })).catch(() => {})
  if (route === "$connect") return ok
  if (route === "$disconnect") {
    const room = await roomOf(id)
    if (!room) return ok
    await db.send(new DeleteItemCommand({ TableName: T, Key: { pk: S("room#" + room), sk: S(id) } }))
    await db.send(new DeleteItemCommand({ TableName: T, Key: { pk: S("conn#" + id), sk: S("-") } }))
    for (const p of await peers(room)) await post(p.sk.S, { type: "peer-left" })
    return ok
  }
  if (!e.body || e.body.length > 64000) return { statusCode: 400 }
  let b
  try { b = JSON.parse(e.body) } catch { return { statusCode: 400 } }
  const room = String(b.room || "")
  if (!/^[A-Z0-9]{4,16}$/.test(room)) return { statusCode: 400 }
  if (route === "join") {
    const role = b.role === "camera" ? "camera" : "screen"
    const ps = await peers(room)
    if (ps.length >= 2) { await post(id, { type: "full" }); return ok }
    await db.send(new PutItemCommand({ TableName: T, Item: { pk: S("room#" + room), sk: S(id), role: S(role), ttl: ttl() } }))
    await db.send(new PutItemCommand({ TableName: T, Item: { pk: S("conn#" + id), sk: S("-"), room: S(room), ttl: ttl() } }))
    for (const p of ps) { await post(p.sk.S, { type: "peer", role }); await post(id, { type: "peer", role: p.role.S }) }
    await post(id, { type: "joined", peers: ps.length })
    return ok
  }
  if (route === "signal") {
    if ((await roomOf(id)) !== room || typeof b.data !== "object") return { statusCode: 403 }
    for (const p of await peers(room)) if (p.sk.S !== id) await post(p.sk.S, { type: "signal", data: b.data })
  }
  return ok
}
