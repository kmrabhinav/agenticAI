import { useState, useEffect, useRef, useCallback, memo } from 'react'

// ============================================================
// STATIC TOOL DEFINITIONS (used when backend not available)
// ============================================================
const TOOLS_STATIC = [
  { name: 'get_weather',        description: 'Get current weather for any city worldwide', category: 'weather',  icon: '⛅', color: '#00d4ff' },
  { name: 'convert_currency',   description: 'Convert between USD, EUR, GBP, INR, JPY',   category: 'finance',  icon: '💱', color: '#00ff88' },
  { name: 'member_lookup',      description: 'Look up loyalty member profile by email',     category: 'identity', icon: '👤', color: '#aa00ff' },
  { name: 'flight_search',      description: 'Search available flights between cities',     category: 'travel',   icon: '✈', color: '#ffaa00' },
  { name: 'book_flight',        description: 'Book a confirmed flight for a member',        category: 'travel',   icon: '🎫', color: '#ffaa00' },
  { name: 'movie_search',       description: 'Search movies by genre (sci-fi, action…)',   category: 'cinema',   icon: '🎬', color: '#ff0090' },
  { name: 'book_movie',         description: 'Book movie tickets (up to 10 seats)',        category: 'cinema',   icon: '🎟', color: '#ff0090' },
  { name: 'get_session_context',description: 'Retrieve stored session state / member data', category: 'system',  icon: '🔑', color: '#7a8ab0' },
]

const SUGGESTIONS = [
  "What's the weather in Tokyo?",
  "Convert 500 USD to EUR",
  "Search sci-fi movies",
  "Flights from NYC to London tomorrow",
  "Weather in Paris and convert 1000 EUR to INR",
  "Look up member test@email.com then search action flights",
]

const LAYER_META = {
  UI:      { color: '#00d4ff', label: 'UI LAYER',      icon: '⬡', subtitle: 'Input Parsing  →  Request Formation' },
  AGENT:   { color: '#aa00ff', label: 'AGENT LAYER',   icon: '◈', subtitle: 'LLM Reasoning  →  Tool Selection' },
  MCP:     { color: '#ffaa00', label: 'MCP LAYER',     icon: '⬢', subtitle: 'JSON-RPC 2.0  →  Tool Invocation' },
  SERVICE: { color: '#00ff88', label: 'SERVICE LAYER', icon: '◉', subtitle: 'REST APIs  →  Mock Services' },
}

// ============================================================
// SIMULATION ENGINE
// ============================================================
function randFloat(min, max, dp = 1) {
  return parseFloat((Math.random() * (max - min) + min).toFixed(dp))
}
function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}
function randChoice(arr) { return arr[randInt(0, arr.length - 1)] }
function randCode(len = 6) {
  return Math.random().toString(36).substring(2, 2 + len).toUpperCase()
}

function getSimulatedResult(toolName, args) {
  const conditions = ['Sunny', 'Partly Cloudy', 'Clear', 'Rainy', 'Windy', 'Overcast']
  const airlines = ['SkyWay Airlines', 'AeroConnect', 'GlobalJet']
  const rates = { USD_EUR:0.92, USD_GBP:0.79, USD_INR:83.50, EUR_USD:1.09, GBP_USD:1.27, EUR_INR:90.80 }

  switch (toolName) {
    case 'get_weather': {
      const t = randFloat(-5, 38)
      return `Weather in ${args.location}:\n  Temperature: ${t}°C\n  Condition: ${randChoice(conditions)}\n  Humidity: ${randInt(30, 90)}%\n  Wind: ${randFloat(2, 35)} km/h`
    }
    case 'convert_currency': {
      const key = `${(args.from_currency||'USD').toUpperCase()}_${(args.to_currency||'EUR').toUpperCase()}`
      const rate = rates[key] || 0.85
      const converted = ((args.amount || 100) * rate).toFixed(2)
      return `${args.amount} ${args.from_currency} = ${converted} ${args.to_currency} (rate: ${rate})`
    }
    case 'member_lookup':
      return `Member Profile:\n  Name: Alice Johnson\n  Email: ${args.email}\n  Member ID: MEM-1001\n  Tier: Gold\n  Points: 52,400`
    case 'flight_search': {
      const dep1 = randInt(6, 14), dep2 = randInt(15, 20)
      return `Flights from ${(args.origin||'NYC').toUpperCase()} to ${(args.destination||'LON').toUpperCase()} on ${args.date}:\n\n  [FL-${randInt(1000,9999)}] ${randChoice(airlines)} | Depart: ${dep1}:00 → Arrive: ${dep1+randInt(5,9)}:30 | $${randFloat(350,800,2)}\n  [FL-${randInt(1000,9999)}] ${randChoice(airlines)} | Depart: ${dep2}:15 → Arrive: ${dep2+randInt(5,9)}:00 | $${randFloat(290,750,2)}`
    }
    case 'book_flight':
      return `Booking Confirmed!\n  Confirmation Code: CONF-${randCode()}\n  Flight: ${args.flight_id}\n  Member: ${args.member_id}\n  Status: confirmed`
    case 'movie_search': {
      const movies = {
        'sci-fi':  [['Quantum Horizon','MOV-301',8.4,'7:00 PM'],['Neural Frontier','MOV-302',7.9,'9:30 PM']],
        'action':  [['Steel Thunder','MOV-401',7.5,'8:00 PM'],['Rogue Protocol','MOV-402',8.0,'9:00 PM']],
        'comedy':  [['Office Chaos','MOV-501',7.2,'6:30 PM'],['The Unlikely Pair','MOV-502',7.8,'8:45 PM']],
        'drama':   [['The Last Letter','MOV-601',8.6,'7:30 PM'],['Echoes of Tomorrow','MOV-602',8.2,'9:15 PM']],
      }
      const list = movies[args.genre?.toLowerCase()] || movies['sci-fi']
      const lines = list.map(([t,id,r,s]) => `  [${id}] ${t} | Rating: ${r}/10 | Showtime: ${s}`)
      return `Movies playing (${args.genre || 'sci-fi'}):\n\n${lines.join('\n')}`
    }
    case 'book_movie': {
      const total = (( args.seats || 1) * randFloat(10, 18, 2)).toFixed(2)
      return `Movie Tickets Booked!\n  Ticket ID: TKT-${randCode()}\n  Movie: ${args.movie_id}\n  Seats: ${args.seats}\n  Total: $${total}\n  Status: confirmed`
    }
    case 'get_session_context':
      return `Current Session Context:\n  member_id: MEM-1001\n  member_name: Alice Johnson\n  member_tier: Gold`
    default:
      return 'Operation completed successfully.'
  }
}

function buildFinalResponse(toolsUsed) {
  const parts = []
  for (const { name: tool, args } of toolsUsed) {
    if (tool === 'get_weather') {
      const t = randFloat(5, 35)
      parts.push(`🌤  The weather in **${args.location}** is currently **${t}°C** with ${randChoice(['sunny skies', 'partly cloudy conditions', 'clear skies', 'light rain'])}. Humidity is around ${randInt(40,80)}%.`)
    } else if (tool === 'convert_currency') {
      const rates = { USD_EUR:0.92, USD_GBP:0.79, USD_INR:83.5, EUR_USD:1.09 }
      const key = `${args.from_currency}_${args.to_currency}`
      const rate = rates[key] || 0.85
      const c = ((args.amount||100) * rate).toFixed(2)
      parts.push(`💱  **${args.amount} ${args.from_currency}** = **${c} ${args.to_currency}** at the current exchange rate of ${rate}.`)
    } else if (tool === 'member_lookup') {
      parts.push(`👤  **Alice Johnson** (MEM-1001) is a **Gold tier** loyalty member with **52,400 reward points**.`)
    } else if (tool === 'flight_search') {
      parts.push(`✈  Found **2 available flights** from **${(args.origin||'NYC').toUpperCase()}** to **${(args.destination||'LON').toUpperCase()}** on ${args.date}. Prices range from $290 to $800. Would you like me to book one?`)
    } else if (tool === 'book_flight') {
      parts.push(`🎫  Flight booked successfully! Your confirmation code is **CONF-${randCode()}**. Have a safe journey!`)
    } else if (tool === 'movie_search') {
      parts.push(`🎬  Now showing in **${args.genre || 'sci-fi'}**: *Quantum Horizon* (8.4/10) at 7:00 PM and *Neural Frontier* (7.9/10) at 9:30 PM. Would you like to book tickets?`)
    } else if (tool === 'book_movie') {
      const total = ((args.seats || 1) * 14.5).toFixed(2)
      parts.push(`🎟  **${args.seats} ticket${args.seats > 1 ? 's' : ''}** booked! Ticket ID: TKT-${randCode()}. Total: **$${total}**. Enjoy the show!`)
    }
  }
  return parts.length > 0
    ? parts.join('\n\n')
    : "I'm OmniAgent — I can check weather, convert currencies, look up members, search and book flights, and find movies. What can I help you with?"
}

async function simulateInit(onEvent) {
  await new Promise(r => setTimeout(r, 800))
  onEvent({ type: 'tools_loaded', timestamp: new Date().toISOString(), tools: TOOLS_STATIC })
}

async function simulateAgentRun(query, tools, onEvent) {
  const low = query.toLowerCase()
  const delay = ms => new Promise(r => setTimeout(r, ms))
  const now = () => new Date().toISOString()

  const needsWeather   = /weather|temperature|temp|forecast|climate/.test(low)
  const needsCurrency  = /convert|currency|usd|eur|gbp|inr|jpy|\d+\s*(dollar|euro|pound)/.test(low)
  const needsMember    = /@|member|lookup|profile/.test(low)
  const needsFlight    = /flight|fly|travel|airport/.test(low)
  const needsBookFlight = /book.*flight|book.*fly|reserve.*flight/.test(low)
  const needsMovie     = /movie|film|cinema|watch|show/.test(low)
  const needsBookMovie  = /book.*movie|book.*ticket|reserve.*seat/.test(low)

  const cityMatch = query.match(/(?:in|for|at|near)\s+([A-Z][a-zA-Z]+(?:\s+[A-Z][a-zA-Z]+)?)/i)
  const city = cityMatch ? cityMatch[1] : 'London'
  const amountMatch = query.match(/(\d+(?:\.\d+)?)\s*([A-Z]{3})/i)
  const amount = amountMatch ? parseFloat(amountMatch[1]) : 100
  const fromCur = (amountMatch?.[2] || 'USD').toUpperCase()
  const toCur = /to\s+([A-Z]{3})/i.exec(query)?.[1]?.toUpperCase() || 'EUR'
  const tomorrowStr = new Date(Date.now() + 86400000).toISOString().split('T')[0]

  // Build the tool call plan
  const toolsToCall = []
  if (needsWeather)    toolsToCall.push({ name: 'get_weather',      args: { location: city } })
  if (needsCurrency)   toolsToCall.push({ name: 'convert_currency', args: { from_currency: fromCur, to_currency: toCur, amount } })
  if (needsMember)     toolsToCall.push({ name: 'member_lookup',    args: { email: 'test@email.com' } })
  if (needsFlight)     toolsToCall.push({ name: 'flight_search',    args: { origin: 'NYC', destination: 'LON', date: tomorrowStr } })
  if (needsBookFlight) toolsToCall.push({ name: 'book_flight',      args: { flight_id: 'FL-4521', member_id: 'MEM-1001' } })
  if (needsMovie)      toolsToCall.push({ name: 'movie_search',     args: { genre: /action/.test(low) ? 'action' : /comedy/.test(low) ? 'comedy' : /drama/.test(low) ? 'drama' : 'sci-fi' } })
  if (needsBookMovie)  toolsToCall.push({ name: 'book_movie',       args: { movie_id: 'MOV-301', seats: 2 } })
  if (toolsToCall.length === 0) toolsToCall.push({ name: 'get_weather', args: { location: 'London' } })

  // UI Layer
  onEvent({ type: 'user_received', timestamp: now(), layer: 'UI', text: query,
    formatted_request: { role: 'user', content: query } })
  await delay(250)

  // Agent Layer: LLM request
  onEvent({ type: 'llm_request', timestamp: now(), layer: 'AGENT',
    message_count: 2, latest_message: query,
    tools_available: (tools.length ? tools : TOOLS_STATIC).map(t => t.name),
    model: 'gpt-4o (simulation)', temperature: 0.3,
    system_prompt_preview: 'You are OmniAgent, a helpful multi-domain assistant...' })
  await delay(500)

  onEvent({ type: 'llm_thinking', timestamp: now(), layer: 'AGENT',
    step: 1, status: `Step 1: Analyzing query — planning ${toolsToCall.length} tool call(s)...`,
    message_count: 2 })
  await delay(700)

  onEvent({ type: 'llm_response_received', timestamp: now(), layer: 'AGENT',
    step: 1, finish_reason: 'tool_calls', has_tool_calls: true,
    content_preview: '',
    tool_calls_planned: toolsToCall.map(t => ({ name: t.name, raw_args: JSON.stringify(t.args) })),
    usage: { prompt_tokens: 285 + randInt(0, 40), completion_tokens: 40 + toolsToCall.length * 15 },
    reasoning: `Identified ${toolsToCall.length} tool call(s) required to fulfill the request.` })
  await delay(200)

  // Execute each tool
  for (const { name: fn, args } of toolsToCall) {
    const callId = `call_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`

    onEvent({ type: 'tool_selected', timestamp: now(), layer: 'AGENT',
      tool: fn, arguments: args,
      reasoning: `Dispatching '${fn}' → MCP protocol layer` })
    await delay(120)

    onEvent({ type: 'mcp_request', timestamp: now(), layer: 'MCP',
      tool: fn, arguments: args,
      protocol: 'JSON-RPC 2.0', transport: 'stdio (subprocess)',
      tool_description: (tools.find(t => t.name === fn) || TOOLS_STATIC.find(t => t.name === fn))?.description || '',
      request: { jsonrpc: '2.0', id: callId, method: 'tools/call', params: { name: fn, arguments: args } } })
    await delay(180)

    onEvent({ type: 'service_request', timestamp: now(), layer: 'SERVICE',
      tool: fn, arguments: args,
      status: `POST http://localhost:8000 ← mcp_server → services.py` })
    await delay(350)

    const result = getSimulatedResult(fn, args)
    onEvent({ type: 'service_response', timestamp: now(), layer: 'SERVICE',
      tool: fn, result, status: 'success' })
    await delay(150)

    onEvent({ type: 'mcp_response', timestamp: now(), layer: 'MCP',
      tool: fn, result,
      response: { jsonrpc: '2.0', id: callId,
        result: { content: [{ type: 'text', text: result }], isError: false } } })
    await delay(120)
  }

  // Agent Layer: LLM synthesis
  onEvent({ type: 'llm_thinking', timestamp: now(), layer: 'AGENT',
    step: 2, status: 'Step 2: Synthesizing all tool results into final response...',
    message_count: 2 + toolsToCall.length * 2 })
  await delay(600)

  const finalText = buildFinalResponse(toolsToCall)
  onEvent({ type: 'llm_response_received', timestamp: now(), layer: 'AGENT',
    step: 2, finish_reason: 'stop', has_tool_calls: false,
    content_preview: finalText,
    tool_calls_planned: [],
    usage: { prompt_tokens: 450 + randInt(0, 80), completion_tokens: 80 + randInt(0, 60) },
    reasoning: 'All tool calls complete — generating final synthesized response.' })
  await delay(300)

  onEvent({ type: 'final_response', timestamp: now(), layer: 'AGENT',
    text: finalText, total_steps: 2,
    total_messages: 2 + toolsToCall.length * 2 + 1 })
}

// ============================================================
// WEBSOCKET HOOK
// ============================================================
function useOmniSocket(onEvent, tools) {
  const [connected, setConnected] = useState(false)
  const [simMode, setSimMode] = useState(false)
  const wsRef = useRef(null)
  const onEventRef = useRef(onEvent)
  const toolsRef = useRef(tools)
  useEffect(() => { onEventRef.current = onEvent }, [onEvent])
  useEffect(() => { toolsRef.current = tools }, [tools])

  useEffect(() => {
    let ws
    let dead = false

    function connect() {
      try {
        ws = new WebSocket('ws://localhost:8001/ws')
        wsRef.current = ws

        ws.onopen = () => {
          if (dead) return
          setConnected(true)
          setSimMode(false)
        }
        ws.onmessage = (e) => {
          try { onEventRef.current(JSON.parse(e.data)) } catch {}
        }
        ws.onerror = () => {
          if (dead) return
          setConnected(false)
          setSimMode(true)
          simulateInit(onEventRef.current)
        }
        ws.onclose = () => {
          if (dead) return
          setConnected(false)
          setSimMode(true)
        }
      } catch {
        setSimMode(true)
        simulateInit(onEventRef.current)
      }
    }

    connect()

    // If not connected within 2s, switch to sim mode
    const timer = setTimeout(() => {
      if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
        setSimMode(true)
        simulateInit(onEventRef.current)
      }
    }, 2000)

    return () => {
      dead = true
      clearTimeout(timer)
      ws?.close()
    }
  }, [])

  const sendMessage = useCallback(async (msg) => {
    if (msg.type === 'user_input') {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify(msg))
      } else {
        await simulateAgentRun(msg.text, toolsRef.current || [], onEventRef.current)
      }
    }
  }, [])

  return { connected, simMode, sendMessage }
}

// ============================================================
// TOOL CARD
// ============================================================
const ToolCard = memo(function ToolCard({ tool, isActive }) {
  const meta = TOOLS_STATIC.find(t => t.name === tool.name) || {}
  const color = meta.color || '#7a8ab0'
  const icon  = meta.icon  || '◈'

  return (
    <div className={`tool-card${isActive ? ' tool-card--active' : ''}`}
      style={{ '--tc': color }}>
      <div className="tool-card__icon">{icon}</div>
      <div className="tool-card__body">
        <div className="tool-card__name">{tool.name.replace(/_/g, '_\u200B')}</div>
        <div className="tool-card__desc">{tool.description}</div>
      </div>
      <div className="tool-card__dot" />
    </div>
  )
})

// ============================================================
// CHAT MESSAGE
// ============================================================
const ChatMessage = memo(function ChatMessage({ msg }) {
  const isUser = msg.role === 'user'
  const time = msg.timestamp ? new Date(msg.timestamp).toLocaleTimeString('en', { hour12: false }) : ''

  const formatted = msg.content.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/\n/g, '<br/>')

  return (
    <div className={`chat-msg chat-msg--${isUser ? 'user' : 'agent'}`}>
      <div className="chat-msg__header">
        <span className="chat-msg__role">{isUser ? '▶ YOU' : '◈ OMNIAGENT'}</span>
        <span className="chat-msg__time">{time}</span>
      </div>
      <div className="chat-msg__bubble"
        dangerouslySetInnerHTML={{ __html: formatted }} />
    </div>
  )
})

// ============================================================
// EVENT LINE
// ============================================================
const EVENT_TYPE_META = {
  user_received:        { label: 'INPUT',      color: '#00d4ff' },
  llm_request:          { label: 'LLM→REQ',    color: '#aa00ff' },
  llm_thinking:         { label: 'THINKING',   color: '#cc66ff' },
  llm_response_received:{ label: 'LLM←RESP',  color: '#aa00ff' },
  tool_selected:        { label: 'TOOL SEL',   color: '#ff8800' },
  mcp_request:          { label: 'MCP→REQ',    color: '#ffaa00' },
  mcp_response:         { label: 'MCP←RESP',   color: '#ffcc44' },
  service_request:      { label: 'SVC→REQ',    color: '#00ff88' },
  service_response:     { label: 'SVC←RESP',   color: '#44ffaa' },
  tool_error:           { label: 'ERROR',      color: '#ff3366' },
  final_response:       { label: 'FINAL',      color: '#00d4ff' },
  tools_loaded:         { label: 'INIT',       color: '#7a8ab0' },
}

function EventLine({ event }) {
  const meta = EVENT_TYPE_META[event.type] || { label: event.type.toUpperCase(), color: '#7a8ab0' }
  const time = event.timestamp ? new Date(event.timestamp).toLocaleTimeString('en', { hour12: false, fractionalSecondDigits: 2 }) : ''

  let summary = ''
  const d = event.data || event

  if (event.type === 'user_received') summary = `"${(d.text||'').slice(0,60)}"`
  else if (event.type === 'llm_request') summary = `${d.message_count} msgs | ${(d.tools_available||[]).length} tools`
  else if (event.type === 'llm_thinking') summary = d.status || `Step ${d.step}`
  else if (event.type === 'llm_response_received') {
    const tc = (d.tool_calls_planned || []).length
    summary = tc ? `${tc} tool call(s) planned | ${d.usage?.prompt_tokens}+${d.usage?.completion_tokens} tokens`
                 : `finish_reason: ${d.finish_reason} | ${d.usage?.completion_tokens} tokens`
  }
  else if (event.type === 'tool_selected') summary = `${d.tool}(${JSON.stringify(d.arguments||{}).slice(0,50)})`
  else if (event.type === 'mcp_request')  summary = `tools/call → ${d.tool}`
  else if (event.type === 'mcp_response') summary = `${d.tool} ← ${(d.result||'').slice(0,60)}`
  else if (event.type === 'service_request') summary = `${d.tool} → REST`
  else if (event.type === 'service_response') summary = `${d.tool}: ${(d.result||'').split('\n')[0]}`
  else if (event.type === 'tool_error') summary = `${d.tool}: ${d.error}`
  else if (event.type === 'final_response') summary = `${d.total_steps} steps | ${(d.text||'').slice(0,60)}...`
  else if (event.type === 'tools_loaded') summary = `${(d.tools||[]).length} tools registered`

  return (
    <div className="ev-line">
      <span className="ev-time">{time}</span>
      <span className="ev-badge" style={{ '--ec': meta.color }}>{meta.label}</span>
      <span className="ev-summary">{summary}</span>
    </div>
  )
}

// ============================================================
// JSON VIEWER (collapsible)
// ============================================================
function JsonView({ data, label }) {
  const [open, setOpen] = useState(false)
  if (!data) return null
  const str = typeof data === 'string' ? data : JSON.stringify(data, null, 2)

  return (
    <div className="json-view">
      <button className="json-toggle" onClick={() => setOpen(o => !o)}>
        <span className="json-arrow">{open ? '▼' : '▶'}</span>
        {label || 'payload'}
        <span className="json-bytes"> [{str.length}b]</span>
      </button>
      {open && <pre className="json-body">{str}</pre>}
    </div>
  )
}

// ============================================================
// LAYER CARD
// ============================================================
function LayerCard({ layerKey, events, isActive }) {
  const meta = LAYER_META[layerKey]
  const listRef = useRef(null)

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight
    }
  }, [events.length])

  const lastEvent = events[events.length - 1]
  const statusText = isActive
    ? (lastEvent ? EVENT_TYPE_META[lastEvent.type]?.label || 'ACTIVE' : 'ACTIVE')
    : events.length > 0 ? 'DONE' : 'IDLE'

  return (
    <div className={`layer-card${isActive ? ' layer-card--active' : ''} ${events.length > 0 && !isActive ? 'layer-card--done' : ''}`}
      style={{ '--lc': meta.color }}>
      <div className="layer-card__header">
        <div className="layer-card__title">
          <span className="layer-card__icon">{meta.icon}</span>
          <span className="layer-card__name">{meta.label}</span>
          <span className="layer-card__subtitle">{meta.subtitle}</span>
        </div>
        <div className={`layer-status layer-status--${statusText.toLowerCase()}`}>
          <span className="layer-status__dot" />
          <span className="layer-status__text">{statusText}</span>
          {events.length > 0 && <span className="layer-status__count">{events.length}</span>}
        </div>
      </div>

      <div className="layer-card__events" ref={listRef}>
        {events.length === 0 ? (
          <div className="layer-empty">// waiting for data stream...</div>
        ) : (
          events.slice(-20).map((ev, i) => (
            <EventLineForLayer key={i} event={ev} layerKey={layerKey} />
          ))
        )}
      </div>
    </div>
  )
}

function EventLineForLayer({ event, layerKey }) {
  const meta = EVENT_TYPE_META[event.type] || { label: event.type, color: '#7a8ab0' }
  const d = event.data || event
  const time = event.timestamp
    ? new Date(event.timestamp).toLocaleTimeString('en', { hour12: false })
    : ''

  let content = null

  if (layerKey === 'UI') {
    if (event.type === 'user_received') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">input</span><span className="ev-val ev-val--str">"{d.text}"</span></div>
          <div className="ev-row"><span className="ev-key">role</span><span className="ev-val ev-val--str">"user"</span></div>
        </div>
      )
    }
  }

  if (layerKey === 'AGENT') {
    if (event.type === 'llm_thinking') {
      content = <div className="ev-thinking"><span className="ev-spinner">⟳</span> {d.status}</div>
    } else if (event.type === 'llm_response_received') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">finish</span><span className="ev-val ev-val--kw">{d.finish_reason}</span></div>
          <div className="ev-row"><span className="ev-key">tokens</span><span className="ev-val ev-val--num">{(d.usage?.prompt_tokens||0)} → {(d.usage?.completion_tokens||0)}</span></div>
          {d.has_tool_calls && d.tool_calls_planned?.map((tc, i) => (
            <div key={i} className="ev-row ev-row--tool">
              <span className="ev-key">call[{i}]</span>
              <span className="ev-val ev-val--fn">{tc.name}({tc.raw_args?.slice(0,60)})</span>
            </div>
          ))}
          {!d.has_tool_calls && d.content_preview && (
            <div className="ev-row"><span className="ev-key">resp</span><span className="ev-val ev-val--str">"{d.content_preview.slice(0,80)}..."</span></div>
          )}
          {d.reasoning && <div className="ev-reasoning">{d.reasoning}</div>}
        </div>
      )
    } else if (event.type === 'tool_selected') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">tool</span><span className="ev-val ev-val--fn">{d.tool}</span></div>
          <JsonView data={d.arguments} label="arguments" />
        </div>
      )
    } else if (event.type === 'final_response') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">steps</span><span className="ev-val ev-val--num">{d.total_steps}</span></div>
          <div className="ev-row"><span className="ev-key">msgs</span><span className="ev-val ev-val--num">{d.total_messages}</span></div>
          <div className="ev-row"><span className="ev-key">text</span><span className="ev-val ev-val--str">"{(d.text||'').slice(0,80)}..."</span></div>
        </div>
      )
    }
  }

  if (layerKey === 'MCP') {
    if (event.type === 'mcp_request') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">method</span><span className="ev-val ev-val--kw">tools/call</span></div>
          <div className="ev-row"><span className="ev-key">tool</span><span className="ev-val ev-val--fn">{d.tool}</span></div>
          <div className="ev-row"><span className="ev-key">transport</span><span className="ev-val ev-val--str">{d.transport}</span></div>
          <JsonView data={d.request} label="JSON-RPC request" />
        </div>
      )
    } else if (event.type === 'mcp_response') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">tool</span><span className="ev-val ev-val--fn">{d.tool}</span></div>
          <div className="ev-row"><span className="ev-key">result</span><span className="ev-val ev-val--str">"{(d.result||'').split('\n')[0]}"</span></div>
          <JsonView data={d.response} label="JSON-RPC response" />
        </div>
      )
    }
  }

  if (layerKey === 'SERVICE') {
    if (event.type === 'service_request') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">tool</span><span className="ev-val ev-val--fn">{d.tool}</span></div>
          <div className="ev-row"><span className="ev-key">status</span><span className="ev-val ev-val--str">{d.status}</span></div>
          <JsonView data={d.arguments} label="request params" />
        </div>
      )
    } else if (event.type === 'service_response') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">tool</span><span className="ev-val ev-val--fn">{d.tool}</span></div>
          <div className="ev-row"><span className="ev-key">status</span><span className="ev-val ev-val--ok">✓ success</span></div>
          <pre className="ev-result">{d.result}</pre>
        </div>
      )
    } else if (event.type === 'tool_error') {
      content = (
        <div className="ev-detail">
          <div className="ev-row"><span className="ev-key">tool</span><span className="ev-val ev-val--fn">{d.tool}</span></div>
          <div className="ev-row"><span className="ev-key">error</span><span className="ev-val ev-val--err">{d.error}</span></div>
        </div>
      )
    }
  }

  return (
    <div className="ev-block">
      <div className="ev-block__header">
        <span className="ev-time">{time}</span>
        <span className="ev-badge" style={{ '--ec': meta.color }}>{meta.label}</span>
      </div>
      {content && <div className="ev-block__body">{content}</div>}
    </div>
  )
}

// ============================================================
// LAYER CONNECTOR (arrow between layers)
// ============================================================
function LayerConnector({ fromLayer, toLayer, isActive }) {
  const color = isActive ? LAYER_META[fromLayer]?.color : '#1a2040'
  return (
    <div className={`layer-connector${isActive ? ' layer-connector--active' : ''}`}
      style={{ '--cc': color }}>
      <div className="connector-line" />
      <div className="connector-arrow">▼</div>
      <div className="connector-line" />
    </div>
  )
}

// ============================================================
// USER PANEL (left side)
// ============================================================
function UserPanel({ messages, tools, activeTool, isProcessing, connected, simMode, onSubmit }) {
  const [input, setInput] = useState('')
  const [showTools, setShowTools] = useState(true)
  const chatRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (chatRef.current) chatRef.current.scrollTop = chatRef.current.scrollHeight
  }, [messages.length, isProcessing])

  const handleSubmit = () => {
    const text = input.trim()
    if (!text || isProcessing) return
    setInput('')
    onSubmit(text)
  }

  const handleKey = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit() }
  }

  const displayTools = tools.length > 0 ? tools : TOOLS_STATIC

  return (
    <div className="user-panel">
      <div className="panel-header">
        <span className="panel-header__icon">▶</span>
        <span className="panel-header__title">OPERATOR CONSOLE</span>
        <span className="panel-header__badge">HUMAN INTERFACE</span>
        <button className="panel-header__toggle" onClick={() => setShowTools(v => !v)}>
          TOOLS {showTools ? '▲' : '▼'}
        </button>
      </div>

      {showTools && (
        <div className="tool-section">
          <div className="tool-section__label">// MCP REGISTERED TOOLS ({displayTools.length})</div>
          <div className="tool-grid">
            {displayTools.map(t => (
              <ToolCard key={t.name} tool={t} isActive={activeTool === t.name} />
            ))}
          </div>
        </div>
      )}

      <div className="chat-area" ref={chatRef}>
        {messages.length === 0 && (
          <div className="chat-welcome">
            <div className="chat-welcome__logo">◈ OMNIAGENT</div>
            <div className="chat-welcome__sub">Agentic Reasoning Engine</div>
            <div className="chat-welcome__hint">Ask me about weather, flights, movies, currency, or member lookup</div>
          </div>
        )}
        {messages.map((msg, i) => <ChatMessage key={i} msg={msg} />)}
        {isProcessing && (
          <div className="chat-msg chat-msg--agent">
            <div className="chat-msg__header">
              <span className="chat-msg__role">◈ OMNIAGENT</span>
            </div>
            <div className="chat-msg__bubble">
              <span className="typing-dot" />
              <span className="typing-dot" />
              <span className="typing-dot" />
            </div>
          </div>
        )}
      </div>

      <div className="suggestions">
        {SUGGESTIONS.slice(0, 3).map((s, i) => (
          <button key={i} className="suggestion"
            onClick={() => { setInput(s); inputRef.current?.focus() }}
            disabled={isProcessing}>
            {s}
          </button>
        ))}
      </div>

      <div className="input-area">
        <textarea
          ref={inputRef}
          className="input-field"
          value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={handleKey}
          placeholder="// Enter query... (Shift+Enter for newline)"
          rows={2}
          disabled={isProcessing}
        />
        <button className={`send-btn${isProcessing ? ' send-btn--busy' : ''}`}
          onClick={handleSubmit} disabled={isProcessing}>
          {isProcessing ? <span className="send-spinner">⟳</span> : '▶ EXECUTE'}
        </button>
      </div>
    </div>
  )
}

// ============================================================
// TECH PANEL (right side)
// ============================================================
function TechPanel({ layerEvents, activeLayer, events }) {
  const evRef = useRef(null)

  useEffect(() => {
    if (evRef.current) evRef.current.scrollTop = evRef.current.scrollHeight
  }, [events.length])

  const layers = ['UI', 'AGENT', 'MCP', 'SERVICE']

  return (
    <div className="tech-panel">
      <div className="panel-header">
        <span className="panel-header__icon">⬢</span>
        <span className="panel-header__title">SYSTEM INTERNALS</span>
        <span className="panel-header__badge">LIVE DATA FLOW</span>
        <span className="live-badge">
          <span className="live-dot" />LIVE
        </span>
      </div>

      <div className="tech-body">
        <div className="layer-stack">
          {layers.map((lk, i) => (
            <div key={lk}>
              <LayerCard
                layerKey={lk}
                events={layerEvents[lk] || []}
                isActive={activeLayer === lk}
              />
              {i < layers.length - 1 && (
                <LayerConnector
                  fromLayer={lk}
                  toLayer={layers[i + 1]}
                  isActive={activeLayer === lk || activeLayer === layers[i + 1]}
                />
              )}
            </div>
          ))}
        </div>

        <div className="event-log-panel">
          <div className="event-log__header">// EVENT STREAM</div>
          <div className="event-log__list" ref={evRef}>
            {events.length === 0
              ? <div className="layer-empty">// waiting...</div>
              : events.slice(-50).map((ev, i) => <EventLine key={i} event={ev} />)
            }
          </div>
        </div>
      </div>
    </div>
  )
}

// ============================================================
// MAIN APP
// ============================================================
export default function App() {
  const [messages,    setMessages]    = useState([])
  const [events,      setEvents]      = useState([])
  const [tools,       setTools]       = useState([])
  const [activeLayer, setActiveLayer] = useState(null)
  const [activeTool,  setActiveTool]  = useState(null)
  const [isProcessing,setIsProcessing]= useState(false)
  const [layerEvents, setLayerEvents] = useState({ UI: [], AGENT: [], MCP: [], SERVICE: [] })
  const activeLayerTimerRef = useRef(null)

  const handleEvent = useCallback((ev) => {
    const { type, timestamp, layer } = ev

    setEvents(prev => [...prev, ev])

    if (layer) {
      setLayerEvents(prev => ({
        ...prev,
        [layer]: [...(prev[layer] || []), ev],
      }))
      setActiveLayer(layer)
      clearTimeout(activeLayerTimerRef.current)
    }

    if (type === 'tool_selected') {
      setActiveTool(ev.tool)
    }

    if (type === 'tools_loaded') {
      setTools(ev.tools || [])
    }

    if (type === 'final_response') {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: ev.text,
        timestamp: ev.timestamp,
      }])
      setIsProcessing(false)
      setActiveTool(null)
      activeLayerTimerRef.current = setTimeout(() => setActiveLayer(null), 1500)
    }

    if (type === 'tool_error') {
      setIsProcessing(false)
      setActiveTool(null)
    }

    if (type === 'error') {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: `⚠ Error: ${ev.message || 'Unknown error'}`,
        timestamp: ev.timestamp,
      }])
      setIsProcessing(false)
      setActiveTool(null)
    }
  }, [])

  const { connected, simMode, sendMessage } = useOmniSocket(handleEvent, tools)

  const handleSubmit = useCallback(async (text) => {
    if (!text.trim() || isProcessing) return

    setMessages(prev => [...prev, { role: 'user', content: text, timestamp: new Date().toISOString() }])
    setLayerEvents({ UI: [], AGENT: [], MCP: [], SERVICE: [] })
    setEvents([])
    setIsProcessing(true)
    setActiveLayer(null)
    setActiveTool(null)

    await sendMessage({ type: 'user_input', text })
  }, [isProcessing, sendMessage])

  return (
    <div className="app">
      {/* Scanline overlay */}
      <div className="scanlines" aria-hidden="true" />

      <header className="app-header">
        <div className="header-brand">
          <span className="brand-glyph">◈</span>
          <span className="brand-name">OMNI<span className="brand-accent">AGENT</span></span>
          <span className="brand-sep">//</span>
          <span className="brand-sub">AGENTIC REASONING ENGINE v1.0</span>
        </div>
        <div className="header-status">
          {simMode && <span className="sim-badge">⚡ SIMULATION</span>}
          <span className={`conn-dot ${connected ? 'conn-dot--on' : 'conn-dot--off'}`} />
          <span className="status-label">{connected ? 'WS:8001 LIVE' : simMode ? 'OFFLINE MODE' : 'CONNECTING...'}</span>
          <span className="status-sep">|</span>
          <span className="status-label">MCP STDIO</span>
          <span className="status-sep">|</span>
          <span className="status-label">GPT-4o</span>
          <span className="status-sep">|</span>
          <span className="status-label">AZURE OPENAI</span>
        </div>
      </header>

      <div className="app-body">
        <UserPanel
          messages={messages}
          tools={tools}
          activeTool={activeTool}
          isProcessing={isProcessing}
          connected={connected}
          simMode={simMode}
          onSubmit={handleSubmit}
        />

        <div className="panel-divider">
          <div className="divider-flow">
            {[0,1,2,3,4].map(i => (
              <div key={i} className="flow-packet" style={{ animationDelay: `${i * 0.4}s` }} />
            ))}
          </div>
        </div>

        <TechPanel
          layerEvents={layerEvents}
          activeLayer={activeLayer}
          events={events}
        />
      </div>
    </div>
  )
}
