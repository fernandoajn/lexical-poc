import { useCallback, useState, useEffect } from 'react'
import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext'
import { $getRoot, $createParagraphNode, CLEAR_EDITOR_COMMAND } from 'lexical'
import { ClearEditorPlugin } from '@lexical/react/LexicalClearEditorPlugin'
import './actions-toolbar.css'

interface ActionsToolbarProps {
  isMarkdownMode: boolean
  onMarkdownModeChange: (isMarkdown: boolean) => void
}

export default function ActionsToolbar({ isMarkdownMode, onMarkdownModeChange }: ActionsToolbarProps) {
  const [editor] = useLexicalComposerContext()
  const [isEditable, setIsEditable] = useState(true)
  const [canClear, setCanClear] = useState(false)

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
      // Switch to Rich Text mode - content is already in editor
      onMarkdownModeChange(false)
    } else {
      // Switch to Markdown mode
      onMarkdownModeChange(true)
    }
  }, [isMarkdownMode, onMarkdownModeChange])

  return (
    <>
      <ClearEditorPlugin />
      <div className="actions-toolbar">
        <div className="actions-group">
          <button
            onClick={handleImport}
            className="action-btn"
            title="Import from JSON file"
            disabled={!isEditable}
          >
            <span className="action-icon">↓</span>
            <span className="action-label">Import</span>
          </button>

          <button
            onClick={handleExport}
            className="action-btn"
            title="Export to JSON file"
          >
            <span className="action-icon">↑</span>
            <span className="action-label">Export</span>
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
