import { useCallback, useState, useEffect, useRef } from 'react'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { $getRoot, $createParagraphNode, $getSelection, CLEAR_EDITOR_COMMAND } from 'lexical'
import { $generateHtmlFromNodes, $generateNodesFromDOM } from '@lexical/html'
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin'
import './actions-toolbar.css'

// Type definitions for Web Speech API
interface SpeechRecognitionEvent extends Event {
  results: SpeechRecognitionResultList
  resultIndex: number
}

interface SpeechRecognitionResultList {
  length: number
  item(index: number): SpeechRecognitionResult
  [index: number]: SpeechRecognitionResult
}

interface SpeechRecognitionResult {
  isFinal: boolean
  length: number
  item(index: number): SpeechRecognitionAlternative
  [index: number]: SpeechRecognitionAlternative
}

interface SpeechRecognitionAlternative {
  transcript: string
  confidence: number
}

interface SpeechRecognition extends EventTarget {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: ((event: Event) => void) | null
  onend: (() => void) | null
  onstart: (() => void) | null
}

declare global {
  interface Window {
    SpeechRecognition: new () => SpeechRecognition
    webkitSpeechRecognition: new () => SpeechRecognition
  }
}

interface ActionsToolbarProps {
  isMarkdownMode: boolean
  onMarkdownModeChange: (isMarkdown: boolean) => void
}

export default function ActionsToolbar({ isMarkdownMode, onMarkdownModeChange }: ActionsToolbarProps) {
  const [editor] = useLexicalComposerContext()
  const [isEditable, setIsEditable] = useState(true)
  const [canClear, setCanClear] = useState(false)
  const [isListening, setIsListening] = useState(false)
  const [isSpeechSupported, setIsSpeechSupported] = useState(false)
  const recognitionRef = useRef<SpeechRecognition | null>(null)

  // Check if speech recognition is supported
  useEffect(() => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    setIsSpeechSupported(!!SpeechRecognition)
  }, [])

  useEffect(() => {
    return editor.registerUpdateListener(({ editorState }) => {
      editorState.read(() => {
        const root = $getRoot()
        const hasContent = root.getTextContent().trim().length > 0
        setCanClear(hasContent)
      })
    })
  }, [editor])

  useEffect(() => {
    setIsEditable(editor.isEditable())
    return editor.registerEditableListener((editable) => {
      setIsEditable(editable)
    })
  }, [editor])

  // Cleanup speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.abort()
      }
    }
  }, [])

  const insertText = useCallback((text: string) => {
    editor.update(() => {
      const selection = $getSelection()
      if (selection) {
        selection.insertText(text)
      } else {
        const root = $getRoot()
        const lastChild = root.getLastChild()
        if (lastChild) {
          lastChild.selectEnd()
          const newSelection = $getSelection()
          if (newSelection) {
            newSelection.insertText(text)
          }
        }
      }
    })
  }, [editor])

  const handleToggleDictation = useCallback(() => {
    if (!isSpeechSupported) {
      alert('Speech recognition is not supported in your browser. Try using Chrome.')
      return
    }

    if (isListening) {
      if (recognitionRef.current) {
        recognitionRef.current.stop()
      }
      setIsListening(false)
      return
    }

    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition
    const recognition = new SpeechRecognition()

    recognition.continuous = true
    recognition.interimResults = true
    recognition.lang = navigator.language || 'en-US'

    recognition.onstart = () => {
      setIsListening(true)
    }

    recognition.onresult = (event: SpeechRecognitionEvent) => {
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i]
        if (result.isFinal) {
          const transcript = result[0].transcript
          insertText(transcript)
        }
      }
    }

    recognition.onerror = (event: Event) => {
      console.error('Speech recognition error:', event)
      setIsListening(false)
    }

    recognition.onend = () => {
      setIsListening(false)
      recognitionRef.current = null
    }

    recognitionRef.current = recognition
    recognition.start()
  }, [isSpeechSupported, isListening, insertText])

  const handleImport = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.json'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return

      const reader = new FileReader()
      reader.onload = (event) => {
        try {
          const content = event.target?.result as string
          const editorState = editor.parseEditorState(content)
          editor.setEditorState(editorState)
        } catch (error) {
          console.error('Failed to import file:', error)
          alert('Failed to import file. Make sure it is a valid Lexical JSON file.')
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }, [editor])

  const handleExport = useCallback(() => {
    const editorState = editor.getEditorState()
    const json = JSON.stringify(editorState.toJSON(), null, 2)
    const blob = new Blob([json], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `lexical-export-${new Date().toISOString().slice(0, 10)}.json`
    link.click()
    URL.revokeObjectURL(url)
  }, [editor])

  const handleImportHtml = useCallback(() => {
    const input = document.createElement('input')
    input.type = 'file'
    input.accept = '.html,.htm'
    input.onchange = (e) => {
      const file = (e.target as HTMLInputElement).files?.[0]
      if (!file) return

      const reader = new FileReader()
      reader.onload = (event) => {
        try {
          const htmlString = event.target?.result as string
          editor.update(() => {
            const parser = new DOMParser()
            const dom = parser.parseFromString(htmlString, 'text/html')
            const nodes = $generateNodesFromDOM(editor, dom)

            const root = $getRoot()
            root.clear()
            root.append(...nodes)
          })
        } catch (error) {
          console.error('Failed to import HTML:', error)
          alert('Failed to import HTML file.')
        }
      }
      reader.readAsText(file)
    }
    input.click()
  }, [editor])

  const handleExportHtml = useCallback(() => {
    editor.getEditorState().read(() => {
      const htmlString = $generateHtmlFromNodes(editor)
      const fullHtml = `<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Exported Document</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 800px; margin: 0 auto; padding: 20px; }
    h1 { font-size: 2em; }
    h2 { font-size: 1.5em; }
    h3 { font-size: 1.2em; }
    blockquote { border-left: 4px solid #1976d2; margin: 1em 0; padding: 0.5em 1em; background: #f5f5f5; }
    code { background: #f0f0f0; padding: 2px 6px; border-radius: 3px; font-family: monospace; }
    pre { background: #2d2d2d; color: #f8f8f2; padding: 1em; border-radius: 4px; overflow-x: auto; }
  </style>
</head>
<body>
${htmlString}
</body>
</html>`

      const blob = new Blob([fullHtml], { type: 'text/html' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = `document-${new Date().toISOString().slice(0, 10)}.html`
      link.click()
      URL.revokeObjectURL(url)
    })
  }, [editor])

  const handleShare = useCallback(() => {
    const editorState = editor.getEditorState()
    const json = JSON.stringify(editorState.toJSON())
    const encoded = btoa(encodeURIComponent(json))
    const url = `${window.location.origin}${window.location.pathname}#doc=${encoded}`

    navigator.clipboard.writeText(url).then(() => {
      alert('Share URL copied to clipboard!')
    }).catch(() => {
      prompt('Copy this URL to share:', url)
    })
  }, [editor])

  const handleClear = useCallback(() => {
    if (confirm('Are you sure you want to clear the editor? This action cannot be undone.')) {
      editor.dispatchCommand(CLEAR_EDITOR_COMMAND, undefined)
      editor.update(() => {
        const root = $getRoot()
        root.clear()
        const paragraph = $createParagraphNode()
        root.append(paragraph)
        paragraph.select()
      })
    }
  }, [editor])

  const handleToggleReadOnly = useCallback(() => {
    editor.setEditable(!editor.isEditable())
  }, [editor])

  const handleToggleMarkdown = useCallback(() => {
    if (isMarkdownMode) {
      onMarkdownModeChange(false)
    } else {
      onMarkdownModeChange(true)
    }
  }, [isMarkdownMode, onMarkdownModeChange])

  return (
    <>
      <ClearEditorPlugin />
      <div className="actions-toolbar">
        <div className="actions-group">
          <button
            onClick={handleToggleDictation}
            className={`action-btn ${isListening ? 'recording' : ''}`}
            title={isListening ? 'Stop dictation' : 'Start dictation (speech-to-text)'}
            disabled={!isEditable || !isSpeechSupported || isMarkdownMode}
          >
            <span className="action-icon">{isListening ? '⏹' : '🎤'}</span>
            <span className="action-label">{isListening ? 'Stop' : 'Dictate'}</span>
          </button>
        </div>

        <div className="actions-divider" />

        <div className="actions-group">
          <button
            onClick={handleImport}
            className="action-btn"
            title="Import from JSON file"
            disabled={!isEditable}
          >
            <span className="action-icon">📄</span>
            <span className="action-label">JSON</span>
          </button>

          <button
            onClick={handleImportHtml}
            className="action-btn"
            title="Import from HTML file"
            disabled={!isEditable}
          >
            <span className="action-icon">↓</span>
            <span className="action-label">HTML</span>
          </button>

          <button
            onClick={handleExport}
            className="action-btn"
            title="Export to JSON file"
          >
            <span className="action-icon">📄</span>
            <span className="action-label">JSON</span>
          </button>

          <button
            onClick={handleExportHtml}
            className="action-btn"
            title="Export to HTML file"
          >
            <span className="action-icon">↑</span>
            <span className="action-label">HTML</span>
          </button>

          <button
            onClick={handleShare}
            className="action-btn"
            title="Copy shareable URL to clipboard"
          >
            <span className="action-icon">🔗</span>
            <span className="action-label">Share</span>
          </button>
        </div>

        <div className="actions-divider" />

        <div className="actions-group">
          <button
            onClick={handleClear}
            className="action-btn danger"
            title="Clear editor content"
            disabled={!canClear || !isEditable}
          >
            <span className="action-icon">🗑</span>
            <span className="action-label">Clear</span>
          </button>
        </div>

        <div className="actions-divider" />

        <div className="actions-group">
          <button
            onClick={handleToggleReadOnly}
            className={`action-btn toggle ${!isEditable ? 'active' : ''}`}
            title={isEditable ? 'Enable read-only mode' : 'Disable read-only mode'}
          >
            <span className="action-icon">{isEditable ? '✏️' : '🔒'}</span>
            <span className="action-label">{isEditable ? 'Editable' : 'Read-Only'}</span>
          </button>

          <button
            onClick={handleToggleMarkdown}
            className={`action-btn toggle ${isMarkdownMode ? 'active' : ''}`}
            title={isMarkdownMode ? 'Switch to Rich Text' : 'Switch to Markdown'}
            disabled={!isEditable}
          >
            <span className="action-icon">{isMarkdownMode ? 'M↓' : 'RT'}</span>
            <span className="action-label">{isMarkdownMode ? 'Markdown' : 'Rich Text'}</span>
          </button>
        </div>
      </div>
    </>
  )
}
