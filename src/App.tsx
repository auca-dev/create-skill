import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  ReactFlow,
  Background,
  Controls,
  BaseEdge,
  ConnectionMode,
  EdgeLabelRenderer,
  MarkerType,
  getSmoothStepPath,
  useStore as useReactFlowStore,
  applyNodeChanges,
  applyEdgeChanges,
  Handle,
  Position,
  type Node,
  type Edge,
  type NodeChange,
  type EdgeChange,
  type Connection,
  type NodeProps,
  type EdgeProps,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './App.css'

const SKILL_NAME = 'auca-visualise'

type InitialNode = {
  id: string
  label: string
  shape: NodeShape
  x: number
  y: number
}

type InitialEdge = {
  id: string
  source: string
  target: string
  label?: string
  side?: boolean
}

const INITIAL_NODES: InitialNode[] = [
  { id: 'root', label: 'X', shape: 'action', x: 0, y: 0 },
]

const INITIAL_EDGES: InitialEdge[] = []

type NodeShape = 'action' | 'question' | 'phase'

type SkillNodeData = {
  label: string
  shape: NodeShape
  onAddChild: (parentId: string, shape: NodeShape) => void
  onAddParent: (childId: string, shape: NodeShape) => void
  onLabelChange: (id: string, label: string) => void
  onDelete: (id: string) => void
  autoFocus?: boolean
}

type SkillNode = Node<SkillNodeData, 'skill'>

type PopoverSide = 'top' | 'bottom'

function SkillNode({ id, data }: NodeProps<SkillNode>) {
  const [editing, setEditing] = useState(data.autoFocus ?? false)
  const [draft, setDraft] = useState(data.label)
  const [popover, setPopover] = useState<PopoverSide | null>(null)
  const [popoverPos, setPopoverPos] = useState<{ top: number; left: number } | null>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const addBtnTopRef = useRef<HTMLButtonElement>(null)
  const addBtnBottomRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!editing) setDraft(data.label)
  }, [data.label, editing])

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editing])

  useEffect(() => {
    if (!popover) {
      setPopoverPos(null)
      return
    }
    const ref = popover === 'top' ? addBtnTopRef : addBtnBottomRef
    if (ref.current) {
      const rect = ref.current.getBoundingClientRect()
      setPopoverPos({
        top: popover === 'top' ? rect.top - 8 : rect.bottom + 8,
        left: rect.left + rect.width / 2,
      })
    }
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (popoverRef.current?.contains(target)) return
      if (addBtnTopRef.current?.contains(target)) return
      if (addBtnBottomRef.current?.contains(target)) return
      setPopover(null)
    }
    window.addEventListener('mousedown', handler, true)
    return () => window.removeEventListener('mousedown', handler, true)
  }, [popover])

  const commit = () => {
    setEditing(false)
    const next = draft.trim()
    if (!next) {
      setDraft(data.label)
      return
    }
    if (next !== data.label) data.onLabelChange(id, next)
  }

  const pickShape = (shape: NodeShape) => {
    const side = popover
    setPopover(null)
    if (side === 'top') data.onAddParent(id, shape)
    else if (side === 'bottom') data.onAddChild(id, shape)
  }

  const isOval = data.shape === 'question'
  const isRoot = id === 'root'

  return (
    <div
      className={`skill-node skill-node-${data.shape}${isRoot ? ' skill-node-root' : ''}`}
      onDoubleClick={() => setEditing(true)}
    >
      {isOval && (
        <svg
          className="oval-bg"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          <ellipse
            cx="50"
            cy="50"
            rx="49"
            ry="49"
            fill={isRoot ? '#1a1a1a' : 'white'}
            stroke="#1a1a1a"
            strokeWidth="1.5"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}
      {!isRoot && (
        <>
          <Handle
            id="top"
            type="source"
            position={Position.Top}
            className="skill-node-port skill-node-port-top"
            isConnectableStart
            isConnectableEnd
          />
          <button
            type="button"
            ref={addBtnTopRef}
            className="skill-node-add skill-node-add-top"
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation()
              setPopover((v) => (v === 'top' ? null : 'top'))
            }}
            title="add parent"
          >
            +
          </button>
        </>
      )}
      <div className="skill-node-content">
        {editing ? (
          <textarea
            ref={inputRef}
            className="skill-node-input nodrag"
            value={draft}
            rows={1}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                commit()
              } else if (e.key === 'Escape') {
                setDraft(data.label)
                setEditing(false)
              }
            }}
          />
        ) : (
          <div className="skill-node-label">{data.label}</div>
        )}
      </div>
      <button
        type="button"
        ref={addBtnBottomRef}
        className="skill-node-add skill-node-add-bottom"
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation()
          setPopover((v) => (v === 'bottom' ? null : 'bottom'))
        }}
        title="add child"
      >
        +
      </button>
      {!isRoot && (
        <button
          type="button"
          className="skill-node-delete"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation()
            data.onDelete(id)
          }}
          title="delete node"
        >
          ×
        </button>
      )}
      {popover &&
        popoverPos &&
        createPortal(
          <div
            ref={popoverRef}
            className="skill-node-popover nodrag"
            style={{
              top: popoverPos.top,
              left: popoverPos.left,
              transform:
                popover === 'top'
                  ? 'translate(-50%, -100%)'
                  : 'translateX(-50%)',
            }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="popover-option"
              onClick={() => pickShape('action')}
            >
              <span className="popover-icon popover-icon-rect" aria-hidden />
              <span>action</span>
            </button>
            <button
              type="button"
              className="popover-option"
              onClick={() => pickShape('question')}
            >
              <span className="popover-icon popover-icon-oval" aria-hidden />
              <span>question</span>
            </button>
            <button
              type="button"
              className="popover-option"
              onClick={() => pickShape('phase')}
            >
              <span className="popover-icon popover-icon-phase" aria-hidden />
              <span>phase</span>
            </button>
          </div>,
          document.body,
        )}
      <Handle
        id="bottom"
        type="source"
        position={Position.Bottom}
        className="skill-node-port skill-node-port-bottom"
        isConnectableStart
        isConnectableEnd
      />
      <Handle
        id="left"
        type="source"
        position={Position.Left}
        className="skill-node-port skill-node-port-left"
        isConnectableStart
        isConnectableEnd
      />
      <Handle
        id="right"
        type="source"
        position={Position.Right}
        className="skill-node-port skill-node-port-right"
        isConnectableStart
        isConnectableEnd
      />
    </div>
  )
}

type SkillEdgeData = {
  label?: string
  onLabelChange: (id: string, label: string) => void
}

type SkillEdge = Edge<SkillEdgeData, 'skill'>

function SkillEdge({
  id,
  source: _source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  markerEnd,
  style,
}: EdgeProps<SkillEdge>) {
  const targetShape = useReactFlowStore((s) => {
    const node = s.nodeLookup.get(target)
    return (node?.data as SkillNodeData | undefined)?.shape
  })
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(data?.label ?? '')
  const inputRef = useRef<HTMLInputElement>(null)

  const arrowOffset = targetShape === 'question' ? 0 : 2
  const adjustedTargetX =
    targetPosition === Position.Left
      ? targetX - arrowOffset
      : targetPosition === Position.Right
        ? targetX + arrowOffset
        : targetX
  const adjustedTargetY =
    targetPosition === Position.Top
      ? targetY - arrowOffset
      : targetPosition === Position.Bottom
        ? targetY + arrowOffset
        : targetY

  const [edgePath, labelX, labelY] = getSmoothStepPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX: adjustedTargetX,
    targetY: adjustedTargetY,
    targetPosition,
    borderRadius: 0,
  })

  useEffect(() => {
    if (!editing) setDraft(data?.label ?? '')
  }, [data?.label, editing])

  useEffect(() => {
    if (editing && inputRef.current) {
      inputRef.current.focus()
      inputRef.current.select()
    }
  }, [editing])

  const commit = () => {
    setEditing(false)
    const next = draft.trim()
    if (next === (data?.label ?? '')) return
    data?.onLabelChange(id, next)
  }

  const hasLabel = !!data?.label
  const showLabel = editing || hasLabel

  return (
    <>
      <BaseEdge id={id} path={edgePath} markerEnd={markerEnd} style={style} />
      <path
        d={edgePath}
        fill="none"
        stroke="transparent"
        strokeWidth={20}
        style={{ cursor: 'pointer' }}
        onDoubleClick={() => setEditing(true)}
      />
      {showLabel && (
        <EdgeLabelRenderer>
          <div
            className="skill-edge-label nodrag nopan"
            style={{
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
            }}
            onDoubleClick={() => setEditing(true)}
          >
            {editing ? (
              <input
                ref={inputRef}
                className="skill-node-input skill-edge-input"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onBlur={commit}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commit()
                  else if (e.key === 'Escape') {
                    setDraft(data?.label ?? '')
                    setEditing(false)
                  }
                }}
              />
            ) : (
              <span>{data?.label}</span>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}

const nodeTypes = { skill: SkillNode }
const edgeTypes = { skill: SkillEdge }

function pickHandles(
  sourceY: number,
  targetY: number,
  hasReverse: boolean,
): { sourceHandle: string; targetHandle: string } {
  if (hasReverse) {
    if (targetY < sourceY) {
      return { sourceHandle: 'right', targetHandle: 'right' }
    }
    return { sourceHandle: 'bottom', targetHandle: 'top' }
  }
  if (targetY < sourceY) {
    return { sourceHandle: 'top', targetHandle: 'bottom' }
  }
  return { sourceHandle: 'bottom', targetHandle: 'top' }
}

function slugify(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'untitled-skill'
  )
}

function treeToStructure(nodes: SkillNode[], edges: Edge[]): string {
  if (nodes.length === 0) return ''

  const root = nodes.find((n) => n.id === 'root')
  const skillName = root?.data.label?.trim() || 'untitled-skill'

  type Child = { node: SkillNode; edgeLabel?: string }
  const childrenOf = new Map<string, Child[]>()
  for (const e of edges) {
    const child = nodes.find((n) => n.id === e.target)
    if (!child) continue
    const label = (e.data as SkillEdgeData | undefined)?.label
    if (!childrenOf.has(e.source)) childrenOf.set(e.source, [])
    childrenOf.get(e.source)!.push({ node: child, edgeLabel: label })
  }

  const visited = new Set<string>()
  const treeLines: string[] = []

  const sanitize = (s: string) => s.replace(/\n/g, '<br>')

  const tagOf = (nodeId: string, node: SkillNode) =>
    nodeId === 'root'
      ? '[skill]'
      : node.data.shape === 'phase'
        ? '[phase]'
        : node.data.shape === 'question'
          ? '[question]'
          : '[action]'

  const walk = (nodeId: string, depth: number, edgeLabel?: string) => {
    const node = nodes.find((n) => n.id === nodeId)
    if (!node) return

    const indent = '  '.repeat(depth)
    const tag = tagOf(nodeId, node)
    const safeEdgeLabel = edgeLabel ? sanitize(edgeLabel) : undefined
    const branchPrefix = safeEdgeLabel ? `(${safeEdgeLabel}) → ` : ''
    const safeLabel = sanitize(node.data.label)

    if (visited.has(nodeId)) {
      treeLines.push(
        `${indent}- ↻ ${branchPrefix}goto #${nodeId} (${tag} "${safeLabel}")`,
      )
      return
    }

    visited.add(nodeId)
    treeLines.push(`${indent}- ${tag} ${branchPrefix}${safeLabel} (#${nodeId})`)

    for (const c of childrenOf.get(nodeId) ?? []) walk(c.node.id, depth + 1, c.edgeLabel)
  }

  walk('root', 0)

  const mermaid = treeToMermaid(nodes, edges)

  return `# Skill structure: ${skillName}

This is a structural outline of a skill, generated from a flowchart editor. Use it to construct a real SKILL.md file at \`~/.claude/skills/${slugify(skillName)}/SKILL.md\`. **Read the legend below carefully** — keywords inside node labels carry hard semantic meaning (\`[MANDATORY]\`, \`[NEVER silent]\`, \`(only if X)\`, \`∈ {enum}\`, etc.) and must be preserved as constraints in the skill you build. Do not add features or steps that aren't in the tree; do not drop steps that are.

## Legend

**Node tags**
- \`[skill]\` — root; the skill name
- \`[phase]\` — a numbered stage / grouping of steps
- \`[action]\` — a concrete step (no decision)
- \`[question]\` — a decision point; children are alternative branches keyed by the edge label

**Keywords inside labels** (semantic markers — treat as hard constraints when reconstructing the skill)
- \`[MANDATORY]\` — must run, never skip
- \`[NEVER silent]\` — must ask the user via \`AskUserQuestion\` (no silent default)
- \`[never skip]\` — emphasis on always-run; no shortcut
- \`(only if X)\` / \`(skip if X)\` — conditional execution gate; phase/action runs (or is skipped) based on flag/state X
- \`→ Y\` — produces output Y or transitions to Y
- \`∈ {a, b, c}\` — value must be one of these enumerated options (use exactly these values in the skill)
- \`<placeholder>\` — variable / argument substituted at runtime
- \`scripts/foo.sh\` — references an actual script file the skill should ship in its \`scripts/\` directory
- \`AskUserQuestion\` — must use the tool of that name (not plain-text prompts) when this appears
- \`BANNED\` — explicitly disallowed values/options

**Tree structure**
- \`(#id)\` — stable node id (use as anchor when describing loops)
- \`↻ goto #id\` — back-edge / loop-back to a node already described above (used for retry loops, revise loops, validate-fail retries, etc.)
- Nesting reflects sequential flow; sibling branches under a \`[question]\` are alternatives keyed by the edge label

**How to recreate the skill**
1. Treat each \`[phase]\` as a numbered phase header in SKILL.md. Preserve numbering exactly (1, 1.5, 2, 3, …).
2. Treat each \`[action]\` under a phase as concrete steps; preserve enumerations (\`∈ {...}\`), tool names (\`AskUserQuestion\`, \`scripts/foo.sh\`), and placeholders verbatim.
3. Treat each \`[question]\` as a decision branch; build all branches as written (don't collapse, don't add).
4. Honor \`[MANDATORY]\`, \`[NEVER silent]\`, \`[never skip]\` as hard constraints in the skill text (use the same emphasis: e.g. "**MANDATORY** — never skip").
5. Honor \`(only if X)\` / \`(skip if X)\` as conditional execution gates (e.g. "Skip this phase if mode=as-is").
6. Honor \`↻\` back-edges as loop-back instructions (e.g. "On validate fail: retry phase 5+7 once, then hard stop"; "User picks 'tweak' → return to phase 5"). Reference the target by its \`(#id)\` when ambiguous.
7. Each phase should have a **gate** (precondition) and **postcondition** derived from its actions; surface them explicitly in the skill if the actions imply verification (e.g. "grep verify or fail loud" → postcondition: "\`.d2\` file contains \`layout-engine: elk\` AND \`direction:\`").

## Tree

${treeLines.join('\n')}

## Flowchart

\`\`\`mermaid
${mermaid}
\`\`\`
`
}

function treeToMermaid(nodes: SkillNode[], edges: Edge[]): string {
  if (nodes.length === 0) return ''

  const escape = (s: string) => s.replace(/"/g, '#quot;')

  const lines: string[] = ['flowchart TD']

  for (const n of nodes) {
    const lbl = escape(n.data.label)
    const decl =
      n.data.shape === 'question'
        ? `  ${n.id}(["${lbl}"])`
        : n.data.shape === 'phase'
          ? `  ${n.id}[["${lbl}"]]`
          : `  ${n.id}["${lbl}"]`
    lines.push(decl)
  }

  for (const e of edges) {
    const lbl = (e.data as SkillEdgeData | undefined)?.label
    if (lbl) {
      lines.push(`  ${e.source} -->|"${escape(lbl)}"| ${e.target}`)
    } else {
      lines.push(`  ${e.source} --> ${e.target}`)
    }
  }

  return lines.join('\n')
}

export default function App() {
  const [nodes, setNodes] = useState<SkillNode[]>([])
  const [edges, setEdges] = useState<Edge[]>([])
  const counterRef = useRef(1)

  const handleLabelChange = useCallback((id: string, label: string) => {
    setNodes((nds) =>
      nds.map((n) => (n.id === id ? { ...n, data: { ...n.data, label } } : n)),
    )
  }, [])

  const handleEdgeLabelChange = useCallback((id: string, label: string) => {
    setEdges((eds) =>
      eds.map((e) =>
        e.id === id
          ? {
              ...e,
              data: {
                ...(e.data ?? {}),
                label: label || undefined,
                onLabelChange: handleEdgeLabelChange,
              },
            }
          : e,
      ),
    )
  }, [])

  const handleDeleteNode = useCallback(
    (nodeId: string) => {
      if (nodeId === 'root') return
      setEdges((es) => {
        const incoming = es.filter((e) => e.target === nodeId)
        const outgoing = es.filter((e) => e.source === nodeId)
        const remaining = es.filter(
          (e) => e.source !== nodeId && e.target !== nodeId,
        )
        const bridge: Edge[] = []
        for (const inE of incoming) {
          for (const outE of outgoing) {
            if (inE.source === outE.target) continue
            const inheritedLabel =
              (outE.data as SkillEdgeData | undefined)?.label ??
              (inE.data as SkillEdgeData | undefined)?.label
            const inSourceNode = nodesRef.current.find((n) => n.id === inE.source)
            const outTargetNode = nodesRef.current.find((n) => n.id === outE.target)
            const hasReverse = remaining.some(
              (e) => e.source === outE.target && e.target === inE.source,
            )
            const bridgeHandles = pickHandles(
              inSourceNode?.position.y ?? 0,
              outTargetNode?.position.y ?? 0,
              hasReverse,
            )
            bridge.push({
              id: `${inE.id}+${outE.id}`,
              source: inE.source,
              target: outE.target,
              ...bridgeHandles,
              type: 'skill',
              markerEnd: { type: MarkerType.ArrowClosed, color: '#1a1a1a', width: 12, height: 12 },
                  data: {
                label: inheritedLabel,
                onLabelChange: handleEdgeLabelChange,
              },
            })
          }
        }
        return [...remaining, ...bridge]
      })
      setNodes((nds) => nds.filter((n) => n.id !== nodeId))
    },
    [handleEdgeLabelChange],
  )

  const handleAddChild = useCallback(
    (parentId: string, shape: NodeShape) => {
      counterRef.current += 1
      const newId = `n${counterRef.current}`
      const newCount = counterRef.current
      setNodes((nds) => {
        const parent = nds.find((n) => n.id === parentId)
        if (!parent) return nds
        const existingChildCount = edgesRef.current.filter(
          (e) => e.source === parentId,
        ).length
        const child: SkillNode = {
          id: newId,
          type: 'skill',
          position: {
            x: parent.position.x + existingChildCount * 240,
            y: parent.position.y + 160,
          },
          data: {
            label:
              shape === 'question'
                ? 'question?'
                : shape === 'phase'
                  ? `phase ${newCount}`
                  : `node ${newCount}`,
            shape,
            onAddChild: handleAddChild,
            onAddParent: handleAddParent,
            onLabelChange: handleLabelChange,
            onDelete: handleDeleteNode,
            autoFocus: true,
          },
        }
        return nds.concat(child)
      })
      setEdges((es) => {
        const parent = nodesRef.current.find((n) => n.id === parentId)
        const edgeLabel = parent?.data.shape === 'question' ? 'DECISION' : undefined
        return es.concat({
          id: `e-${parentId}-${newId}`,
          source: parentId,
          target: newId,
          sourceHandle: 'bottom',
          targetHandle: 'top',
          type: 'skill',
          markerEnd: { type: MarkerType.ArrowClosed, color: '#1a1a1a', width: 12, height: 12 },
          data: { label: edgeLabel, onLabelChange: handleEdgeLabelChange },
        })
      })
    },
    [handleLabelChange, handleEdgeLabelChange],
  )

  const handleAddParent = useCallback(
    (childId: string, shape: NodeShape) => {
      counterRef.current += 1
      const newId = `n${counterRef.current}`
      const newCount = counterRef.current
      setNodes((nds) => {
        const child = nds.find((n) => n.id === childId)
        if (!child) return nds
        const parentIds = edgesRef.current
          .filter((e) => e.target === childId)
          .map((e) => e.source)
        const parents = nds.filter((n) => parentIds.includes(n.id))
        const position =
          parents.length > 0
            ? {
                x:
                  (child.position.x +
                    parents.reduce((s, p) => s + p.position.x, 0) / parents.length) /
                  2,
                y:
                  (child.position.y +
                    parents.reduce((s, p) => s + p.position.y, 0) / parents.length) /
                  2,
              }
            : { x: child.position.x, y: child.position.y - 160 }
        const newParent: SkillNode = {
          id: newId,
          type: 'skill',
          position,
          data: {
            label:
              shape === 'question'
                ? 'question?'
                : shape === 'phase'
                  ? `phase ${newCount}`
                  : `node ${newCount}`,
            shape,
            onAddChild: handleAddChild,
            onAddParent: handleAddParent,
            onLabelChange: handleLabelChange,
            onDelete: handleDeleteNode,
            autoFocus: true,
          },
        }
        return nds.concat(newParent)
      })
      setEdges((es) => {
        const repointed = es.map((e) =>
          e.target === childId
            ? { ...e, id: `e-${e.source}-${newId}`, target: newId }
            : e,
        )
        const edgeLabel = shape === 'question' ? 'DECISION' : undefined
        return repointed.concat({
          id: `e-${newId}-${childId}`,
          source: newId,
          target: childId,
          sourceHandle: 'bottom',
          targetHandle: 'top',
          type: 'skill',
          markerEnd: { type: MarkerType.ArrowClosed, color: '#1a1a1a', width: 12, height: 12 },
          data: { label: edgeLabel, onLabelChange: handleEdgeLabelChange },
        })
      })
    },
    [handleLabelChange, handleEdgeLabelChange],
  )

  const nodesRef = useRef<SkillNode[]>([])
  const edgesRef = useRef<Edge[]>([])
  useEffect(() => {
    nodesRef.current = nodes
  }, [nodes])
  useEffect(() => {
    edgesRef.current = edges
  }, [edges])

  type TreeFileData = { nodes: InitialNode[]; edges: InitialEdge[] }
  const [seedData, setSeedData] = useState<TreeFileData | null>(null)

  useEffect(() => {
    fetch('/api/tree?t=' + Date.now())
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('non-ok'))))
      .then((d: TreeFileData) => {
        if (!d?.nodes?.length) {
          setSeedData({ nodes: INITIAL_NODES, edges: INITIAL_EDGES })
          return
        }
        setSeedData(d)
      })
      .catch(() => setSeedData({ nodes: INITIAL_NODES, edges: INITIAL_EDGES }))
  }, [])

  const buildNodesFromSeed = useCallback(
    (seed: TreeFileData): SkillNode[] =>
      seed.nodes.map((n) => ({
        id: n.id,
        type: 'skill',
        position: { x: n.x, y: n.y },
        data: {
          label: n.label,
          shape: n.shape,
          onAddChild: handleAddChild,
          onAddParent: handleAddParent,
          onLabelChange: handleLabelChange,
          onDelete: handleDeleteNode,
        },
      })),
    [handleAddChild, handleAddParent, handleLabelChange, handleDeleteNode],
  )

  const buildEdgesFromSeed = useCallback(
    (seed: TreeFileData): Edge[] =>
      seed.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: e.side ? 'right' : 'bottom',
        targetHandle: e.side ? 'right' : 'top',
        type: 'skill',
        markerEnd: { type: MarkerType.ArrowClosed, color: '#1a1a1a', width: 12, height: 12 },
        data: { label: e.label, onLabelChange: handleEdgeLabelChange },
      })),
    [handleEdgeLabelChange],
  )

  const initializedRef = useRef(false)
  useEffect(() => {
    if (initializedRef.current) return
    if (!seedData) return
    initializedRef.current = true

    const maxId = seedData.nodes.reduce((max, n) => {
      const m = n.id.match(/^[a-z]?(\d+)$/i)
      if (!m) return max
      return Math.max(max, parseInt(m[1]!, 10))
    }, 0)
    counterRef.current = Math.max(counterRef.current, maxId)

    setNodes(buildNodesFromSeed(seedData))
    setEdges(buildEdgesFromSeed(seedData))
  }, [seedData, buildNodesFromSeed, buildEdgesFromSeed])

  const writeTimerRef = useRef<number | null>(null)
  useEffect(() => {
    if (!initializedRef.current) return
    if (writeTimerRef.current) window.clearTimeout(writeTimerRef.current)
    writeTimerRef.current = window.setTimeout(() => {
      const data: TreeFileData = {
        nodes: nodes.map((n) => ({
          id: n.id,
          label: n.data.label,
          shape: n.data.shape,
          x: n.position.x,
          y: n.position.y,
        })),
        edges: edges.map((e) => ({
          id: e.id,
          source: e.source,
          target: e.target,
          label: (e.data as SkillEdgeData | undefined)?.label,
          side: e.sourceHandle === 'right' && e.targetHandle === 'right',
        })),
      }
      fetch('/api/tree', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data, null, 2),
      }).catch((err) => console.warn('tree save failed', err))
    }, 500)
    return () => {
      if (writeTimerRef.current) window.clearTimeout(writeTimerRef.current)
    }
  }, [nodes, edges])

  const handleReloadFromFile = useCallback(async () => {
    try {
      const r = await fetch('/api/tree?t=' + Date.now())
      if (!r.ok) return
      const d: TreeFileData = await r.json()
      if (!d?.nodes) return
      const maxId = d.nodes.reduce((max, n) => {
        const m = n.id.match(/^[a-z]?(\d+)$/i)
        if (!m) return max
        return Math.max(max, parseInt(m[1]!, 10))
      }, 0)
      counterRef.current = Math.max(counterRef.current, maxId)
      setNodes(buildNodesFromSeed(d))
      setEdges(buildEdgesFromSeed(d))
    } catch (err) {
      console.warn('reload failed', err)
    }
  }, [buildNodesFromSeed, buildEdgesFromSeed])

  const onNodesChange = useCallback(
    (changes: NodeChange<SkillNode>[]) =>
      setNodes((nds) => applyNodeChanges(changes, nds)),
    [],
  )
  const onEdgesChange = useCallback(
    (changes: EdgeChange[]) => setEdges((eds) => applyEdgeChanges(changes, eds)),
    [],
  )
  const onConnect = useCallback(
    (params: Connection) => {
      if (!params.source || !params.target) return
      if (params.target === 'root') return
      if (params.source === params.target) return
      const sourceHandle = params.sourceHandle ?? 'bottom'
      const targetHandle = params.targetHandle ?? 'top'
      setEdges((eds) => {
        const existing = eds.find(
          (e) => e.source === params.source && e.target === params.target,
        )
        if (existing) {
          if (
            existing.sourceHandle === sourceHandle &&
            existing.targetHandle === targetHandle
          ) {
            return eds
          }
          return eds.map((e) =>
            e.id === existing.id ? { ...e, sourceHandle, targetHandle } : e,
          )
        }
        return eds.concat({
          id: `e-${params.source}-${params.target}`,
          source: params.source!,
          target: params.target!,
          sourceHandle,
          targetHandle,
          type: 'skill',
          markerEnd: { type: MarkerType.ArrowClosed, color: '#1a1a1a', width: 12, height: 12 },
          data: { onLabelChange: handleEdgeLabelChange },
        })
      })
    },
    [handleEdgeLabelChange],
  )

  const structureMd = useMemo(() => treeToStructure(nodes, edges), [nodes, edges])
  const [structureCollapsed, setStructureCollapsed] = useState(false)

  const [isConnecting, setIsConnecting] = useState(false)
  const handleConnectStart = useCallback(() => setIsConnecting(true), [])
  const handleConnectEnd = useCallback(() => setIsConnecting(false), [])

  const [edgeMenu, setEdgeMenu] = useState<{ edgeId: string; x: number; y: number } | null>(
    null,
  )
  const edgeMenuRef = useRef<HTMLDivElement>(null)

  const handleEdgeContextMenu = useCallback(
    (event: React.MouseEvent, edge: Edge) => {
      event.preventDefault()
      setEdgeMenu({ edgeId: edge.id, x: event.clientX, y: event.clientY })
    },
    [],
  )

  const handleDeleteEdge = useCallback((edgeId: string) => {
    setEdges((es) => es.filter((e) => e.id !== edgeId))
    setEdgeMenu(null)
  }, [])

  useEffect(() => {
    if (!edgeMenu) return
    const handler = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (edgeMenuRef.current?.contains(target)) return
      setEdgeMenu(null)
    }
    const escHandler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setEdgeMenu(null)
    }
    window.addEventListener('mousedown', handler, true)
    window.addEventListener('keydown', escHandler)
    return () => {
      window.removeEventListener('mousedown', handler, true)
      window.removeEventListener('keydown', escHandler)
    }
  }, [edgeMenu])

  const [copied, setCopied] = useState(false)
  const copyTimerRef = useRef<number | null>(null)
  const handleCopyStructure = useCallback(async () => {
    const md = structureMd
    let ok = false
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(md)
        ok = true
      }
    } catch (err) {
      console.warn('clipboard api failed, falling back', err)
    }
    if (!ok) {
      const ta = document.createElement('textarea')
      ta.value = md
      ta.style.position = 'fixed'
      ta.style.top = '-9999px'
      ta.style.left = '-9999px'
      document.body.appendChild(ta)
      ta.focus()
      ta.select()
      try {
        ok = document.execCommand('copy')
      } catch (err) {
        console.warn('execCommand copy failed', err)
      }
      ta.remove()
    }
    if (ok) {
      setCopied(true)
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1500)
    }
  }, [structureMd])

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current)
    }
  }, [])

  const handleDownloadStructure = useCallback(() => {
    const root = nodes.find((n) => n.id === 'root')
    const slug = slugify(root?.data.label?.trim() || 'untitled-skill')
    const blob = new Blob([structureMd], { type: 'text/markdown' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `${slug}-structure.md`
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(url)
  }, [nodes, structureMd])

  const [downloading, setDownloading] = useState(false)
  const handleDownload = useCallback(async () => {
    if (downloading) return
    setDownloading(true)
    try {
      const src = treeToMermaid(nodes, edges)
      const res = await fetch('https://kroki.io/mermaid/png', {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain' },
        body: src,
      })
      if (!res.ok) throw new Error(`kroki ${res.status}`)
      const blob = await res.blob()
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      const root = nodes.find((n) => n.id === 'root')
      const slug = slugify(root?.data.label?.trim() || 'untitled-skill')
      a.download = `${slug}.png`
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
    } catch (err) {
      console.warn('download failed', err)
    } finally {
      setDownloading(false)
    }
  }, [downloading, nodes, edges])

  return (
    <div
      className={isConnecting ? 'app-root is-connecting' : 'app-root'}
      style={{ width: '100vw', height: '100vh', position: 'relative' }}
    >
      <div className="btn-group">
        <button
          type="button"
          className="copy-md-btn copy-md-btn-secondary"
          onClick={handleReloadFromFile}
          title="reload tree from tree.json (use after claude updates the file)"
        >
          reload from file
        </button>
        <button
          type="button"
          className="copy-md-btn copy-md-btn-secondary"
          onClick={handleCopyStructure}
        >
          {copied ? 'copied!' : 'copy structure'}
        </button>
        <button
          type="button"
          className="copy-md-btn copy-md-btn-secondary"
          onClick={handleDownloadStructure}
        >
          download structure
        </button>
        <button
          type="button"
          className="copy-md-btn"
          onClick={handleDownload}
          disabled={downloading}
        >
          {downloading ? 'rendering…' : 'download as png'}
        </button>
      </div>
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={nodeTypes}
        edgeTypes={edgeTypes}
        connectionMode={ConnectionMode.Loose}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        onConnectStart={handleConnectStart}
        onConnectEnd={handleConnectEnd}
        onEdgeContextMenu={handleEdgeContextMenu}
        minZoom={0.1}
        maxZoom={2}
        fitView
        fitViewOptions={{ padding: 0.15, maxZoom: 1, minZoom: 1 }}
      >
        <Background />
        <Controls />
      </ReactFlow>
      {edgeMenu &&
        createPortal(
          <div
            ref={edgeMenuRef}
            className="edge-context-menu nodrag"
            style={{ top: edgeMenu.y, left: edgeMenu.x }}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              className="edge-context-menu-item edge-context-menu-item-danger"
              onClick={() => handleDeleteEdge(edgeMenu.edgeId)}
            >
              delete connection
            </button>
          </div>,
          document.body,
        )}
      <div className="structure-panel">
        <button
          type="button"
          className="structure-panel-header"
          onClick={() => setStructureCollapsed((v) => !v)}
          title={structureCollapsed ? 'expand' : 'collapse'}
        >
          <span>structure preview</span>
          <span className="structure-panel-chevron">{structureCollapsed ? '+' : '−'}</span>
        </button>
        {!structureCollapsed && (
          <div className="structure-panel-body">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>{structureMd}</ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  )
}
