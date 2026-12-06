import { useState } from 'react'

export function Example() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [isDragging, setIsDragging] = useState(false)
  const [inputValue, setInputValue] = useState('')

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  return (
    <div className="theme-bg" data-theme={theme}>
      <div className="theme-overlay page-container">
        {/* 頁首：主題切換與說明 */}
        <header
          className="glass-card"
          style={{
            padding: '20px 24px',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div>
            <h1 style={{ margin: 0, fontSize: '20px' }}>
              全域通用 CSS 組件指南
            </h1>
            <p className="text-muted" style={{ margin: '4px 0 0', fontSize: '14px' }}>
              定義於 <code>src/styles/theme.css</code>，透過{' '}
              <code>data-theme=&quot;{theme}&quot;</code> 切換深淺樣式
            </p>
          </div>
          <button
            type="button"
            className="btn-primary"
            onClick={toggleTheme}
          >
            切換為{theme === 'light' ? '深色' : '淺色'}主題
          </button>
        </header>

        {/* 1. 容器組件 */}
        <section className="glass-card" style={{ padding: '24px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>
            1. 容器組件：<code>.glass-card</code> 與 <code>.surface-panel</code>
          </h2>
          <p className="text-muted" style={{ margin: '0 0 16px', fontSize: '14px' }}>
            外層這張卡片是 <code>.glass-card</code>（半透明毛玻璃 + 模糊背景），適合放在山景背景上。
          </p>
          <div className="surface-panel" style={{ padding: '16px' }}>
            <strong>.surface-panel</strong>
            <p className="text-muted" style={{ margin: '6px 0 0', fontSize: '14px' }}>
              實底次級面板，適合用來包覆列表項目、設定區塊或內層資訊，讓層次更分明。
            </p>
          </div>
        </section>

        {/* 2. 按鈕系統 */}
        <section className="glass-card" style={{ padding: '24px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>
            2. 按鈕系統：<code>.btn-primary</code> / <code>.btn-secondary</code> /{' '}
            <code>.btn-ghost</code>
          </h2>
          <p className="text-muted" style={{ margin: '0 0 16px', fontSize: '14px' }}>
            統一圓角、內距與 hover 過渡效果，依操作重要性區分視覺權重。
          </p>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px' }}>
            <button type="button" className="btn-primary">
              .btn-primary（主要操作）
            </button>
            <button type="button" className="btn-secondary">
              .btn-secondary（次要操作）
            </button>
            <button type="button" className="btn-ghost">
              .btn-ghost（輕量文字鈕）
            </button>
          </div>
        </section>

        {/* 3. 表單輸入與輔助文字 */}
        <section className="glass-card" style={{ padding: '24px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>
            3. 輸入框與輔助文字：<code>.input-field</code> / <code>.text-muted</code>
          </h2>
          <p className="text-muted" style={{ margin: '0 0 16px', fontSize: '14px' }}>
            自動適配深淺主題的聚焦框線（<code>var(--primary)</code>）與提示字顏色。
          </p>
          <input
            type="text"
            className="input-field"
            placeholder="輸入檔案名稱或搜尋關鍵字..."
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
          />
        </section>

        {/* 4. 檔案拖曳上傳區 */}
        <section className="glass-card" style={{ padding: '24px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>
            4. 拖曳上傳區：<code>.dropzone</code>（支援 <code>.is-dragging</code>）
          </h2>
          <p className="text-muted" style={{ margin: '0 0 16px', fontSize: '14px' }}>
            滑鼠移入或拖曳檔案經過時會自動切換背景底色。
          </p>
          <div
            className={`dropzone ${isDragging ? 'is-dragging' : ''}`}
            onDragOver={(e) => {
              e.preventDefault()
              setIsDragging(true)
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault()
              setIsDragging(false)
            }}
          >
            <p style={{ margin: '0 0 6px', fontWeight: 600 }}>
              {isDragging ? '放開滑鼠即可上傳檔案' : '將檔案拖曳至此處，或點擊選擇'}
            </p>
            <p className="text-muted" style={{ margin: '0 0 16px', fontSize: '13px' }}>
              支援 PNG、JPG、PDF，單檔上限 50 MB
            </p>
            <button type="button" className="btn-primary">
              選擇檔案
            </button>
          </div>
        </section>

        {/* 5. 狀態色變數 */}
        <section className="glass-card" style={{ padding: '24px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '16px' }}>
            5. 狀態色變數：<code>--status-success</code> /{' '}
            <code>--status-warning</code> / <code>--status-error</code>
          </h2>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '20px', fontSize: '14px', fontWeight: 600 }}>
            <span style={{ color: 'var(--status-success)' }}>● 上傳成功 (Success)</span>
            <span style={{ color: 'var(--status-warning)' }}>● 檔案過大提醒 (Warning)</span>
            <span style={{ color: 'var(--status-error)' }}>● 上傳失敗 (Error)</span>
          </div>
        </section>
      </div>
    </div>
  )
}

export default Example
