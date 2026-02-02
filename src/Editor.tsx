import { useCallback, useEffect, useRef, useState } from 'react'
import { LexicalComposer } from '@lexical/react/LexicalComposer'
import { RichTextPlugin } from '@lexical/react/LexicalRichTextPlugin'
import { ContentEditable } from '@lexical/react/LexicalContentEditable'
import { HistoryPlugin } from '@lexical/react/LexicalHistoryPlugin'
import { OnChangePlugin } from '@lexical/react/LexicalOnChangePlugin'
import { LexicalErrorBoundary } from '@lexical/react/LexicalErrorBoundary'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { MarkdownShortcutPlugin } from '@lexical/react/LexicalMarkdownShortcutPlugin'
import { ListPlugin } from '@lexical/react/LexicalListPlugin'
import { LinkPlugin } from '@lexical/react/LexicalLinkPlugin'
import { HeadingNode, QuoteNode } from '@lexical/rich-text'
import { ListNode, ListItemNode } from '@lexical/list'
import { LinkNode, AutoLinkNode } from '@lexical/link'
import { CodeNode } from '@lexical/code'
import { $convertToMarkdownString, $convertFromMarkdownString, TRANSFORMERS } from '@lexical/markdown'
import { EditorState, $getRoot } from 'lexical'
import Toolbar from './Toolbar'
import ActionsToolbar from './ActionsToolbar'
import './editor.css'

const AUTOSAVE_DELAY = 1000

const theme = {
  paragraph: 'editor-paragraph',
  heading: {
    h1: 'editor-heading-h1',
    h2: 'editor-heading-h2',
    h3: 'editor-heading-h3',
  },
  list: {
    ul: 'editor-list-ul',
    ol: 'editor-list-ol',
    listitem: 'editor-listitem',
  },
  quote: 'editor-quote',
  code: 'editor-code',
  link: 'editor-link',
  text: {
    bold: 'editor-text-bold',
    italic: 'editor-text-italic',
    underline: 'editor-text-underline',
    strikethrough: 'editor-text-strikethrough',
    code: 'editor-text-code',
  },
}

const nodes = [HeadingNode, QuoteNode, ListNode, ListItemNode, LinkNode, AutoLinkNode, CodeNode]

function onError(error: Error): void {
  console.error(error)
}

// Plugin to load initial content
function InitialContentPlugin({ initialState }: { initialState: string | null }) {
  const [editor] = useLexicalComposerContext()
  const hasLoaded = useRef(false)

  useEffect(() => {
    if (!hasLoaded.current) {
      hasLoaded.current = true

      // Check for shared doc in URL hash
      const hash = window.location.hash
      if (hash.includes('doc=')) {
        try {
          const encoded = hash.split('doc=')[1]
          const json = decodeURIComponent(atob(encoded))
          const editorState = editor.parseEditorState(json)
          editor.setEditorState(editorState)
          // Clear hash after loading
          window.history.replaceState(null, '', window.location.pathname)
          return
        } catch (e) {
          console.error('Failed to load shared document:', e)
        }
      }

      // Load from initial state or default
      if (initialState) {
        editor.update(() => {
          $convertFromMarkdownString(initialState, TRANSFORMERS)
        })
      }
    }
  }, [editor, initialState])

  return null
}

// Plugin to handle markdown mode
function MarkdownModePlugin({
  isMarkdownMode,
  markdownContent,
  onMarkdownChange,
}: {
  isMarkdownMode: boolean
  markdownContent: string
  onMarkdownChange: (content: string) => void
}) {
  const [editor] = useLexicalComposerContext()
  const prevModeRef = useRef(isMarkdownMode)

  useEffect(() => {
    // When switching TO markdown mode
    if (isMarkdownMode && !prevModeRef.current) {
      editor.getEditorState().read(() => {
        const markdown = $convertToMarkdownString(TRANSFORMERS)
        onMarkdownChange(markdown)
      })
    }

    // When switching FROM markdown mode
    if (!isMarkdownMode && prevModeRef.current) {
      editor.update(() => {
        $convertFromMarkdownString(markdownContent, TRANSFORMERS)
      })
    }

    prevModeRef.current = isMarkdownMode
  }, [editor, isMarkdownMode, markdownContent, onMarkdownChange])

  return null
}

function AutosavePlugin({
  onSave,
  debounceMs = AUTOSAVE_DELAY,
}: {
  onSave: (editorState: EditorState, markdown: string) => void
  debounceMs?: number
}) {
  const [editor] = useLexicalComposerContext()
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const handleChange = useCallback(
    (editorState: EditorState) => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }

      timeoutRef.current = setTimeout(() => {
        editorState.read(() => {
          const markdown = $convertToMarkdownString(TRANSFORMERS)
          const root = $getRoot()
          const hasContent = root.getTextContent().trim().length > 0
          if (hasContent) {
            onSave(editorState, markdown)
          }
        })
      }, debounceMs)
    },
    [onSave, debounceMs]
  )

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      handleChange(editorState)
    })
  }, [editor, handleChange])

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current)
      }
    }
  }, [])

  return null
}

function ToolsPanel({ onExportMarkdown }: { onExportMarkdown: () => void }) {
  return (
    <div className="tools-panel">
      <section className="tools-section">
        <h3>Export</h3>
        <button onClick={onExportMarkdown} className="export-btn">
          Export to Markdown
        </button>
      </section>

      <section className="tools-section">
        <h3>Markdown Shortcuts</h3>
        <ul className="shortcuts-list">
          <li><kbd>#</kbd> + space = Heading 1</li>
          <li><kbd>##</kbd> + space = Heading 2</li>
          <li><kbd>**text**</kbd> = Bold</li>
          <li><kbd>*text*</kbd> = Italic</li>
          <li><kbd>-</kbd> + space = Bullet list</li>
          <li><kbd>1.</kbd> + space = Numbered list</li>
          <li><kbd>&gt;</kbd> + space = Blockquote</li>
          <li><kbd>`code`</kbd> = Inline code</li>
        </ul>
      </section>

      <section className="tools-section">
        <h3>Keyboard Shortcuts</h3>
        <ul className="shortcuts-list">
          <li><kbd>Ctrl+B</kbd> = Bold</li>
          <li><kbd>Ctrl+I</kbd> = Italic</li>
          <li><kbd>Ctrl+U</kbd> = Underline</li>
          <li><kbd>Ctrl+Z</kbd> = Undo</li>
          <li><kbd>Ctrl+Y</kbd> = Redo</li>
        </ul>
      </section>
    </div>
  )
}

function MarkdownExportHandler({ exportRef }: { exportRef: React.MutableRefObject<(() => string) | null> }) {
  const [editor] = useLexicalComposerContext()

  useEffect(() => {
    exportRef.current = () => {
      let markdown = ''
      editor.getEditorState().read(() => {
        markdown = $convertToMarkdownString(TRANSFORMERS)
      })
      return markdown
    }
    return () => {
      exportRef.current = null
    }
  }, [editor, exportRef])

  return null
}

export default function Editor() {
  const [activeTab, setActiveTab] = useState<'editor' | 'tools'>('editor')
  const [saveStatus, setSaveStatus] = useState<string>('')
  const [exportedMarkdown, setExportedMarkdown] = useState<string>('')
  const [showMarkdownModal, setShowMarkdownModal] = useState(false)
  const [isMarkdownMode, setIsMarkdownMode] = useState(false)
  const [markdownContent, setMarkdownContent] = useState('')
  const exportRef = useRef<(() => string) | null>(null)

  const initialMarkdown = `# Welcome to Lexical Editor

Start typing here...
`

  const handleSave = useCallback((_editorState: EditorState, markdown: string) => {
    localStorage.setItem('lexical-poc-content', markdown)
    localStorage.setItem('lexical-poc-state', JSON.stringify(_editorState.toJSON()))
    setSaveStatus('Saved')
    setTimeout(() => setSaveStatus(''), 2000)
  }, [])

  const handleExportMarkdown = useCallback(() => {
    if (exportRef.current) {
      const markdown = exportRef.current()
      setExportedMarkdown(markdown)
      setShowMarkdownModal(true)
    }
  }, [])

  const handleMarkdownModeChange = useCallback((newMode: boolean) => {
    setIsMarkdownMode(newMode)
  }, [])

  const initialConfig = {
    namespace: 'LexicalPoc',
    theme,
    nodes,
    onError,
  }

  return (
    <div className="editor-wrapper">
      <div className="tabs">
        <button
          className={`tab ${activeTab === 'editor' ? 'active' : ''}`}
          onClick={() => setActiveTab('editor')}
        >
          Editor
        </button>
        <button
          className={`tab ${activeTab === 'tools' ? 'active' : ''}`}
          onClick={() => setActiveTab('tools')}
        >
          Tools & Help
        </button>
        {saveStatus && <span className="save-indicator">{saveStatus}</span>}
      </div>

      <LexicalComposer initialConfig={initialConfig}>
        <MarkdownExportHandler exportRef={exportRef} />
        <MarkdownModePlugin
          isMarkdownMode={isMarkdownMode}
          markdownContent={markdownContent}
          onMarkdownChange={setMarkdownContent}
        />

        {activeTab === 'editor' ? (
          <div className="editor-container">
            {!isMarkdownMode && <Toolbar />}
            <div className="editor-inner">
              {isMarkdownMode ? (
                <textarea
                  className="markdown-textarea"
                  value={markdownContent}
                  onChange={(e) => setMarkdownContent(e.target.value)}
                  placeholder="Write markdown here..."
                  spellCheck={false}
                />
              ) : (
                <RichTextPlugin
                  contentEditable={<ContentEditable className="editor-input" />}
                  placeholder={<div className="editor-placeholder">Start typing...</div>}
                  ErrorBoundary={LexicalErrorBoundary}
                />
              )}
            </div>
            <ActionsToolbar
              isMarkdownMode={isMarkdownMode}
              onMarkdownModeChange={handleMarkdownModeChange}
            />
          </div>
        ) : (
          <ToolsPanel onExportMarkdown={handleExportMarkdown} />
        )}

        <HistoryPlugin />
        <ListPlugin />
        <LinkPlugin />
        <OnChangePlugin onChange={() => {}} />
        <MarkdownShortcutPlugin transformers={TRANSFORMERS} />
        <InitialContentPlugin initialState={initialMarkdown} />
        <AutosavePlugin onSave={handleSave} />
      </LexicalComposer>

      {showMarkdownModal && (
        <div className="modal-overlay" onClick={() => setShowMarkdownModal(false)}>
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>Exported Markdown</h3>
              <button onClick={() => setShowMarkdownModal(false)} className="modal-close">&times;</button>
            </div>
            <pre className="markdown-output">{exportedMarkdown}</pre>
            <button
              className="copy-btn"
              onClick={() => {
                navigator.clipboard.writeText(exportedMarkdown)
              }}
            >
              Copy to Clipboard
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
