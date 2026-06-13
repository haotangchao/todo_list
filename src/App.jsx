import { useEffect, useMemo, useState } from 'react'
import './App.css'

const STORAGE_KEY = 'todo-reminder.tasks'
const FILTERS = ['all', 'active', 'done', 'overdue']

const filterLabels = {
  all: '全部',
  active: '进行中',
  done: '已完成',
  overdue: '已逾期',
}

function getInitialDueTime() {
  const date = new Date()
  date.setHours(date.getHours() + 1)
  date.setMinutes(Math.ceil(date.getMinutes() / 5) * 5, 0, 0)
  return toInputDateTime(date)
}

function toInputDateTime(date) {
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

function formatDueTime(value) {
  return new Intl.DateTimeFormat('zh-CN', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function getTaskStatus(task, now) {
  if (task.done) return 'done'
  if (new Date(task.dueAt).getTime() < now) return 'overdue'
  return 'active'
}

function App() {
  const [tasks, setTasks] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? []
    } catch {
      return []
    }
  })
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [dueAt, setDueAt] = useState(getInitialDueTime)
  const [filter, setFilter] = useState('all')
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
  }, [tasks])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 30_000)
    return () => window.clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!('Notification' in window) || Notification.permission !== 'granted') {
      return
    }

    tasks.forEach((task) => {
      const isDue = !task.done && !task.notified && new Date(task.dueAt).getTime() <= now
      if (!isDue) return

      new Notification('待办事项提醒', {
        body: task.note ? `${task.title} - ${task.note}` : task.title,
      })

      setTasks((current) =>
        current.map((item) => (item.id === task.id ? { ...item, notified: true } : item)),
      )
    })
  }, [now, tasks])

  const stats = useMemo(() => {
    return tasks.reduce(
      (totals, task) => {
        const status = getTaskStatus(task, now)
        totals.total += 1
        totals[status] += 1
        return totals
      },
      { total: 0, active: 0, done: 0, overdue: 0 },
    )
  }, [now, tasks])

  const visibleTasks = useMemo(() => {
    return tasks
      .filter((task) => filter === 'all' || getTaskStatus(task, now) === filter)
      .sort((a, b) => Number(a.done) - Number(b.done) || new Date(a.dueAt) - new Date(b.dueAt))
  }, [filter, now, tasks])

  function handleAddTask(event) {
    event.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) return

    setTasks((current) => [
      {
        id: crypto.randomUUID(),
        title: trimmedTitle,
        note: note.trim(),
        dueAt,
        done: false,
        notified: false,
        createdAt: new Date().toISOString(),
      },
      ...current,
    ])
    setTitle('')
    setNote('')
    setDueAt(getInitialDueTime())
  }

  function toggleTask(taskId) {
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? { ...task, done: !task.done } : task)),
    )
  }

  function deleteTask(taskId) {
    setTasks((current) => current.filter((task) => task.id !== taskId))
  }

  async function requestNotificationPermission() {
    if ('Notification' in window) {
      await Notification.requestPermission()
      setNow(Date.now())
    }
  }

  const canNotify = 'Notification' in window
  const notificationPermission = canNotify ? Notification.permission : 'unsupported'

  return (
    <main className="app-shell">
      <section className="workspace">
        <header className="topbar">
          <div>
            <p className="eyebrow">Todo Reminder</p>
            <h1>待办事项提醒</h1>
          </div>
          <button
            className="ghost-button"
            type="button"
            onClick={requestNotificationPermission}
            disabled={!canNotify || notificationPermission === 'granted'}
          >
            {notificationPermission === 'granted' ? '提醒已开启' : '开启提醒'}
          </button>
        </header>

        <section className="summary-grid" aria-label="待办统计">
          <article>
            <span>{stats.total}</span>
            <p>总事项</p>
          </article>
          <article>
            <span>{stats.active}</span>
            <p>进行中</p>
          </article>
          <article>
            <span>{stats.overdue}</span>
            <p>已逾期</p>
          </article>
          <article>
            <span>{stats.done}</span>
            <p>已完成</p>
          </article>
        </section>

        <form className="task-form" onSubmit={handleAddTask}>
          <label>
            事项
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="例如：提交周报"
              maxLength={60}
            />
          </label>
          <label>
            提醒时间
            <input
              type="datetime-local"
              value={dueAt}
              onChange={(event) => setDueAt(event.target.value)}
            />
          </label>
          <label className="wide-field">
            备注
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="可选：地点、材料或下一步"
              maxLength={120}
            />
          </label>
          <button className="primary-button" type="submit">
            添加待办
          </button>
        </form>

        <nav className="filter-tabs" aria-label="筛选待办">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              className={filter === item ? 'active' : ''}
              onClick={() => setFilter(item)}
            >
              {filterLabels[item]}
            </button>
          ))}
        </nav>

        <section className="task-list" aria-live="polite">
          {visibleTasks.length === 0 ? (
            <div className="empty-state">
              <h2>当前没有待办</h2>
              <p>添加一个事项，并设置提醒时间。</p>
            </div>
          ) : (
            visibleTasks.map((task) => {
              const status = getTaskStatus(task, now)
              return (
                <article className={`task-card ${status}`} key={task.id}>
                  <button
                    className="check-button"
                    type="button"
                    aria-label={task.done ? '标记为未完成' : '标记为完成'}
                    onClick={() => toggleTask(task.id)}
                  >
                    {task.done ? '✓' : ''}
                  </button>
                  <div className="task-content">
                    <div className="task-line">
                      <h2>{task.title}</h2>
                      <span className="status-pill">{filterLabels[status]}</span>
                    </div>
                    {task.note && <p>{task.note}</p>}
                    <time dateTime={task.dueAt}>提醒：{formatDueTime(task.dueAt)}</time>
                  </div>
                  <button
                    className="delete-button"
                    type="button"
                    aria-label="删除待办"
                    onClick={() => deleteTask(task.id)}
                  >
                    删除
                  </button>
                </article>
              )
            })
          )}
        </section>
      </section>
    </main>
  )
}

export default App
