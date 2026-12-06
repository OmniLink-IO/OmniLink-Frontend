import { useState } from 'react'
import defaultAvatar from '../assets/default_avatar.png'

export function Example() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light')
  const [isDragging, setIsDragging] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
  }

  return (
    <div className="theme-bg" data-theme={theme}>
      <div className="theme-overlay">
        {/* 頂部導覽列：來自 navbar.css */}
        <nav className="navbar">
          <div className="navbar-inner">
            <a href="#top" className="navbar-brand">
              Alpine Vault
            </a>
            <div className="navbar-nav">
              <a href="#upload" className="navbar-link is-active">
                檔案上傳
              </a>
              <a href="#files" className="navbar-link">
                我的檔案
              </a>
              <a href="#shared" className="navbar-link">
                已分享
              </a>
            </div>
            <div className="navbar-actions">
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={toggleTheme}
              >
                {theme === 'light' ? '深色模式' : '淺色模式'}
              </button>
              <img
                src={defaultAvatar}
                alt="使用者頭像"
                className="navbar-avatar"
              />
            </div>
          </div>
        </nav>

        <main className="page-container">
          {/* 單一焦點主控台：外層毛玻璃，內層以細線邊框與漸進圓角區分層次 */}
          <section className="glass-card" style={{ padding: '28px' }}>
            <header
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'flex-start',
                flexWrap: 'wrap',
                gap: '16px',
                paddingBottom: '20px',
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ maxWidth: '58ch' }}>
                <h1 style={{ margin: 0, fontSize: '22px', letterSpacing: '-0.01em' }}>
                  CSS 共用組件與主題系統
                </h1>
                <p className="text-muted" style={{ margin: '6px 0 0', fontSize: '14px' }}>
                  定義於 <code>src/styles/theme.css</code>，以山景毛玻璃為主容器，內層元件維持低干擾的線框層次。
                </p>
              </div>
              <button
                type="button"
                className="btn btn-primary"
                onClick={toggleTheme}
              >
                切換為{theme === 'light' ? '深色' : '淺色'}模式
              </button>
            </header>

            {/* 拖曳上傳區 */}
            <div style={{ marginTop: '24px' }}>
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
                <p style={{ margin: '0 0 4px', fontWeight: 600 }}>
                  {isDragging ? '放開滑鼠開始上傳' : '拖曳檔案到此處，或從電腦選取'}
                </p>
                <p className="text-muted" style={{ margin: '0 0 16px', fontSize: '13px' }}>
                  <code>.dropzone</code> 支援 hover 與 <code>.is-dragging</code> 狀態切換
                </p>
                <button type="button" className="btn btn-primary">
                  選擇檔案
                </button>
              </div>
            </div>

            {/* 檔案列表列與進度條 */}
            <div style={{ marginTop: '24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <div className="file-row">
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px', marginBottom: '6px' }}>
                    <span style={{ fontWeight: 600, fontSize: '14px' }}>network-lab-report.pdf</span>
                    <span className="text-muted text-mono">4.2 MB</span>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: '72%' }} />
                  </div>
                </div>
                <button type="button" className="btn btn-ghost">
                  取消
                </button>
              </div>

              <div className="file-row">
                <div>
                  <div style={{ fontWeight: 600, fontSize: '14px' }}>backup-archive.tar.gz</div>
                  <div className="text-muted text-mono">18.6 MB</div>
                </div>
                <span className="status-dot status-success">已完成</span>
              </div>
            </div>

            {/* 次級面板：表單、按鈕層級與狀態色 */}
            <div
              className="surface-panel"
              style={{
                marginTop: '24px',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '16px',
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: '14px', marginBottom: '8px' }}>
                  搜尋與篩選（<code>.input-field</code>）
                </div>
                <input
                  type="text"
                  className="input-field"
                  placeholder="搜尋檔名或副檔名..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
              </div>

              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                  <button type="button" className="btn btn-primary">
                    開始上傳
                  </button>
                  <button type="button" className="btn btn-secondary">
                    複製連結
                  </button>
                  <button type="button" className="btn btn-ghost">
                    略過
                  </button>
                  <button type="button" className="btn btn-secondary" disabled>
                    已停用
                  </button>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px' }}>
                  <span className="status-dot status-success">完成</span>
                  <span className="status-dot status-warning">容量警示</span>
                  <span className="status-dot status-error">連線失敗</span>
                </div>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}

export default Example
