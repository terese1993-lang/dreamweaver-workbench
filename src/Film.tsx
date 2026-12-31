import { useEffect, useRef, useState } from 'react'
import { CirclePlay, X } from 'lucide-react'
import captions from './film-captions.json'
import './film.css'

const chapters = {
  lite: [
    [0, '选择常用功能'],
    [7, '聊聊今天，找个话题'],
    [21, '按提示写正文'],
    [32, '预览与存稿'],
  ],
  full: [
    [0, '配置创作工作台'],
    [18, '截图与链接入库'],
    [30, '思维导图'],
    [42, '四步写作与对标'],
    [58, '预览与体检'],
    [65, '算法加减权'],
    [78, '解析商单 Brief'],
    [86, '一键制作'],
  ],
} as const

function clock(s: number) {
  return Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0')
}

export function Film({ edition }: { edition: keyof typeof chapters }) {
  const [opened, open] = useState(false)
  return (
    <>
      <button
        className="film-open"
        type="button"
        aria-label="影片介绍"
        aria-haspopup="dialog"
        onClick={() => open(true)}
      >
        <CirclePlay />
        <span>影片介绍</span>
      </button>
      {opened && <Player edition={edition} close={() => open(false)} />}
    </>
  )
}
function Player({ edition, close }: { edition: keyof typeof chapters; close: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const movie = useRef<HTMLVideoElement>(null)
  const [position, seek] = useState(0)
  const [duration, length] = useState(0)
  const [issue, report] = useState('')
  const [attempt, retry] = useState(0)
  const lite = edition === 'lite'
  const src = (lite ? '../' : './') + 'films/' + edition + '.mp4'
  const sections = chapters[edition]
  const line = captions[edition].findLast(([time]) => Number(time) <= position)?.[1]
  useEffect(() => {
    const el = dialog.current!
    el.showModal()
    return () => el.close()
  }, [])
  useEffect(() => {
    const v = movie.current!
    const timer = window.setTimeout(() => {
      if (v.readyState < 2 && !v.error) report('加载较慢，可以稍后重试或单独打开。')
    }, 10000)
    return () => {
      window.clearTimeout(timer)
      v.pause()
    }
  }, [attempt])
  return (
    <dialog
      className="film-player"
      ref={dialog}
      aria-label="影片介绍"
      onCancel={close}
      onClick={(e) => {
        if (e.target === dialog.current) close()
      }}
    >
      <div className="film-content">
        <div className="film-title">
          <strong>{lite ? '发帖极简版' : '全功能版'} · 影片介绍</strong>
          <button type="button" aria-label="关闭影片" onClick={close}>
            <X />
          </button>
        </div>
        <p className="film-about">
          {lite
            ? '没想好写什么？先聊聊今天，或贴一篇旧文分析写法，再跟着问题写出自己的推文。'
            : '我把自己常用的编剧和内容创作方法放进了织梦者。X 推文、自媒体提纲、小说、剧本和游戏剧本都能写。用思维导图找回截图和链接，没思路时聊聊今天，也能分析对标文风。算法规则库用白话解释公开参数的加减权。商单可自动解析 Brief，接入 Agent 后可一键制作。首次只选常用模块，以后随时增减。我自己也在用，会持续更新。'}
        </p>
        <video
          key={attempt}
          ref={movie}
          aria-label="工作台操作演示，含中文解说与字幕"
          controls
          playsInline
          preload="auto"
          src={src}
          onLoadedMetadata={(e) => length(e.currentTarget.duration)}
          onCanPlay={() => report('')}
          onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
          onError={() => report('影片加载失败，请检查网络或换用支持 MP4 的浏览器。')}
        />
        {!issue && <p className="film-caption">{duration ? line : '正在加载影片…'}</p>}
        {issue && (
          <div className="film-error" role="alert">
            {issue}
            <button
              onClick={() => {
                report('')
                seek(0)
                length(0)
                retry(attempt + 1)
              }}
            >
              重新加载
            </button>
          </div>
        )}
        <div className="film-title">
          <strong>章节看点 {duration > 0 && ' · ' + clock(duration)}</strong>
          <a href={src} target="_blank" rel="noreferrer">
            单独打开影片
          </a>
        </div>
        <div className="film-chapters">
          {sections.map(([time, label], i) => (
            <button
              key={time}
              disabled={!duration || !!movie.current?.error}
              aria-current={
                position >= time && position < (sections[i + 1]?.[0] ?? Infinity) ? 'true' : undefined
              }
              onClick={() => {
                const v = movie.current!
                v.currentTime = time
                void v.play().catch((e) => {
                  if (e.name !== 'AbortError') report('请点击画面中的播放按钮继续。')
                })
              }}
            >
              <time>{clock(time)}</time>
              {label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}
