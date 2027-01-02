import { buildCommentTree, countReplies } from '@/lib/plugins/notionComments'
import { useRouter } from 'next/router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

const ROOT_PAGE_SIZE = 10
const REPLY_PAGE_SIZE = 2

// 界面文案：/en 页面用英文，其余用中文
const TEXT = {
  zh: {
    justNow: '刚刚',
    minutesAgo: n => `${n} 分钟前`,
    hoursAgo: n => `${n} 小时前`,
    loadFailed: '评论加载失败，请重试',
    nameReserved: '这个名字是作者专用的，换一个名字吧',
    tooMany: '评论太频繁了，请稍后再试',
    badInput: '内容或邮箱格式不对，请检查一下',
    submitFailed: '评论提交失败，请稍后重试',
    pending: '评论已提交，审核通过后显示。',
    posted: '评论已发布。',
    author: '作者',
    reply: '回复',
    hideReplies: '收起回复',
    viewReplies: n => `查看 ${n} 条回复`,
    moreReplies: '展开更多回复',
    title: '评论',
    count: n => `${n} 条`,
    replyingTo: name => `正在回复 @${name}`,
    cancel: '取消',
    replyPlaceholder: '写下回复...',
    commentPlaceholder: '写下你的评论...',
    namePlaceholder: '你的名字',
    emailPlaceholder: '邮箱（选填，有人回复时通知你）',
    submitting: '提交中...',
    submit: '评论',
    emailNote: '邮箱不会公开，只用来通知你收到了回复。',
    retry: '重试',
    moreComments: '加载更多评论',
    empty: '还没有评论，来写第一条吧。'
  },
  en: {
    justNow: 'just now',
    minutesAgo: n => `${n} min ago`,
    hoursAgo: n => `${n} hr ago`,
    loadFailed: 'Could not load comments. Please try again.',
    nameReserved: 'This name is reserved for the author. Please pick another one.',
    tooMany: 'Too many comments in a short time. Please try again later.',
    badInput: 'Please check your comment and email address.',
    submitFailed: 'Could not post your comment. Please try again later.',
    pending: 'Comment submitted. It will appear once approved.',
    posted: 'Comment posted.',
    author: 'Author',
    reply: 'Reply',
    hideReplies: 'Hide replies',
    viewReplies: n => (n === 1 ? 'View 1 reply' : `View ${n} replies`),
    moreReplies: 'Show more replies',
    title: 'Comments',
    count: n => (n === 1 ? '1 comment' : `${n} comments`),
    replyingTo: name => `Replying to @${name}`,
    cancel: 'Cancel',
    replyPlaceholder: 'Write a reply...',
    commentPlaceholder: 'Write a comment...',
    namePlaceholder: 'Your name',
    emailPlaceholder: 'Email (optional, for reply alerts)',
    submitting: 'Posting...',
    submit: 'Comment',
    emailNote:
      'Your email stays private. It is only used to tell you about replies.',
    retry: 'Retry',
    moreComments: 'Load more comments',
    empty: 'No comments yet. Be the first to write one.'
  }
}

const formatTime = (value, t, dateLocale) => {
  const date = new Date(value)
  const diff = Date.now() - date.getTime()
  if (Number.isNaN(diff)) return ''
  if (diff < 60 * 1000) return t.justNow
  if (diff < 60 * 60 * 1000) return t.minutesAgo(Math.floor(diff / 60000))
  if (diff < 24 * 60 * 60 * 1000) return t.hoursAgo(Math.floor(diff / 3600000))
  return date.toLocaleDateString(dateLocale)
}

// 名字和邮箱记在读者自己的浏览器里，下次不用重填
const PROFILE_KEY = 'notion-comments-profile'

const getInitial = name => (name || '?').trim().slice(0, 1).toUpperCase()

const NotionComments = ({ postId }) => {
  const isEn = /^en/i.test(useRouter().locale || '')
  const t = isEn ? TEXT.en : TEXT.zh
  const [comments, setComments] = useState([])
  const [content, setContent] = useState('')
  const [author, setAuthor] = useState('')
  const [nickname, setNickname] = useState('')
  const [website, setWebsite] = useState('')
  const [replyTo, setReplyTo] = useState('')
  const [expandedReplies, setExpandedReplies] = useState({})
  const [visibleReplyCounts, setVisibleReplyCounts] = useState({})
  const [visibleRootCount, setVisibleRootCount] = useState(ROOT_PAGE_SIZE)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const contentRef = useRef(null)

  const loadComments = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(
        `/api/notion-comments?postId=${encodeURIComponent(postId)}`
      )
      if (!response.ok) throw new Error('Failed to load comments')
      setComments(await response.json())
    } catch (error) {
      setError(t.loadFailed)
    } finally {
      setLoading(false)
    }
  }, [postId, t])

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(PROFILE_KEY) || '{}')
      if (saved.nickname) setNickname(saved.nickname)
      if (saved.email) setAuthor(saved.email)
    } catch (e) {}
  }, [])

  useEffect(() => {
    if (!postId) return
    void loadComments()
  }, [loadComments, postId])

  const commentTree = useMemo(() => buildCommentTree(comments), [comments])
  const visibleRoots = commentTree.slice(0, visibleRootCount)
  const replyTarget = comments.find(comment => comment.id === replyTo)

  const submitComment = async event => {
    event.preventDefault()
    if (!content.trim() || !nickname.trim() || submitting) return

    setSubmitting(true)
    setError('')
    setNotice('')
    try {
      const response = await fetch('/api/notion-comments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          postId,
          content,
          author,
          nickname,
          parentId: replyTo,
          website
        })
      })
      if (!response.ok) {
        const message =
          response.status === 403
            ? t.nameReserved
            : response.status === 429
              ? t.tooMany
              : response.status === 400
                ? t.badInput
                : t.submitFailed
        throw new Error(message)
      }
      const result = await response.json()
      try {
        localStorage.setItem(
          PROFILE_KEY,
          JSON.stringify({ nickname: nickname.trim(), email: author.trim() })
        )
      } catch (e) {}
      setContent('')
      setReplyTo('')
      setNotice(result.pending ? t.pending : t.posted)
      if (replyTo) {
        setExpandedReplies(current => ({ ...current, [replyTo]: true }))
      }
      await loadComments()
    } catch (error) {
      setError(error.message || t.submitFailed)
    } finally {
      setSubmitting(false)
    }
  }

  const startReply = comment => {
    setReplyTo(comment.id)
    setExpandedReplies(current => ({ ...current, [comment.id]: true }))
    setVisibleReplyCounts(current => ({
      ...current,
      [comment.id]: current[comment.id] || REPLY_PAGE_SIZE
    }))
    contentRef.current?.focus()
  }

  const toggleReplies = commentId => {
    setExpandedReplies(current => ({
      ...current,
      [commentId]: !current[commentId]
    }))
    setVisibleReplyCounts(current => ({
      ...current,
      [commentId]: current[commentId] || REPLY_PAGE_SIZE
    }))
  }

  const showMoreReplies = commentId => {
    setVisibleReplyCounts(current => ({
      ...current,
      [commentId]: (current[commentId] || REPLY_PAGE_SIZE) + REPLY_PAGE_SIZE
    }))
  }

  const renderComment = (comment, level = 0) => {
    const replies = comment.children || []
    const hasReplies = replies.length > 0
    const repliesOpen = expandedReplies[comment.id] || level > 0
    const replyCount = countReplies(comment)
    const visibleReplyCount = visibleReplyCounts[comment.id] || REPLY_PAGE_SIZE
    const visibleReplies =
      level === 0 ? replies.slice(0, visibleReplyCount) : replies

    return (
      <article
        key={comment.id}
        className={`flex gap-3 border-gray-200 py-4 dark:border-gray-700 ${
          level === 0 ? 'border-b' : 'border-l pl-3 sm:pl-4'
        }`}
      >
        {comment.isAuthor ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            alt={comment.author}
            className='h-9 w-9 shrink-0 rounded-full object-cover'
            height={36}
            src='/avatar-author.jpg'
            width={36}
          />
        ) : (
          <div className='flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-900 text-sm font-semibold text-white dark:bg-gray-100 dark:text-gray-900'>
            {getInitial(comment.author)}
          </div>
        )}
        <div className='min-w-0 flex-1'>
          <header className='flex flex-wrap items-center gap-2 text-sm'>
            <span className='font-medium text-gray-900 dark:text-gray-100'>
              {comment.author}
            </span>
            {comment.isAuthor && (
              <span className='rounded bg-blue-600 px-1.5 py-0.5 text-xs leading-none text-white'>
                {t.author}
              </span>
            )}
            <time className='text-gray-500 dark:text-gray-400'>
              {formatTime(
                comment.createdTime,
                t,
                isEn ? 'en-US' : undefined
              )}
            </time>
          </header>

          <p className='mt-2 whitespace-pre-wrap break-words text-sm leading-6 text-gray-800 dark:text-gray-200'>
            {comment.content}
          </p>

          <div className='mt-2 flex flex-wrap items-center gap-3 text-sm'>
            <button
              type='button'
              className='text-blue-600 hover:underline dark:text-blue-400'
              onClick={() => startReply(comment)}
            >
              {t.reply}
            </button>

            {hasReplies && level === 0 && (
              <button
                type='button'
                className='text-gray-600 hover:underline dark:text-gray-300'
                onClick={() => toggleReplies(comment.id)}
              >
                {repliesOpen ? t.hideReplies : t.viewReplies(replyCount)}
              </button>
            )}
          </div>

          {hasReplies && repliesOpen && (
            <div className='mt-3 space-y-1'>
              {visibleReplies.map(child => renderComment(child, level + 1))}
              {level === 0 && visibleReplyCount < replies.length && (
                <button
                  type='button'
                  className='ml-12 text-sm text-gray-600 hover:underline dark:text-gray-300'
                  onClick={() => showMoreReplies(comment.id)}
                >
                  {t.moreReplies}
                </button>
              )}
            </div>
          )}
        </div>
      </article>
    )
  }

  return (
    <div className='space-y-5'>
      <section className='rounded-md border border-gray-200 p-4 dark:border-gray-700'>
        <div className='mb-3 flex items-center justify-between gap-3'>
          <h3 className='text-base font-semibold text-gray-900 dark:text-gray-100'>
            {t.title}
          </h3>
          <span className='text-sm text-gray-500 dark:text-gray-400'>
            {t.count(comments.length)}
          </span>
        </div>

        {replyTarget && (
          <div className='mb-3 flex items-center justify-between gap-3 rounded-md bg-gray-100 px-3 py-2 text-sm dark:bg-gray-800'>
            <span className='truncate'>{t.replyingTo(replyTarget.author)}</span>
            <button
              type='button'
              className='shrink-0 text-gray-600 hover:underline dark:text-gray-300'
              onClick={() => setReplyTo('')}
            >
              {t.cancel}
            </button>
          </div>
        )}

        <form
          className='space-y-3'
          onSubmit={event => {
            void submitComment(event)
          }}
        >
          <textarea
            ref={contentRef}
            className='w-full rounded-md border border-gray-300 bg-transparent p-3 text-sm outline-none focus:border-blue-500 dark:border-gray-600'
            maxLength={2000}
            onChange={event => setContent(event.target.value)}
            placeholder={replyTarget ? t.replyPlaceholder : t.commentPlaceholder}
            required
            rows={4}
            value={content}
          />
          <input
            aria-hidden='true'
            autoComplete='off'
            className='hidden'
            onChange={event => setWebsite(event.target.value)}
            tabIndex={-1}
            value={website}
          />
          <div className='grid gap-2 sm:grid-cols-[1fr_1.4fr_auto]'>
            <input
              className='min-w-0 rounded-md border border-gray-300 bg-transparent p-2 text-sm outline-none focus:border-blue-500 dark:border-gray-600'
              maxLength={40}
              onChange={event => setNickname(event.target.value)}
              placeholder={t.namePlaceholder}
              required
              value={nickname}
            />
            <input
              className='min-w-0 rounded-md border border-gray-300 bg-transparent p-2 text-sm outline-none focus:border-blue-500 dark:border-gray-600'
              maxLength={254}
              onChange={event => setAuthor(event.target.value)}
              placeholder={t.emailPlaceholder}
              type='email'
              value={author}
            />
            <button
              type='submit'
              className='rounded-md bg-blue-600 px-4 py-2 text-sm text-white disabled:opacity-60'
              disabled={submitting}
            >
              {submitting ? t.submitting : replyTarget ? t.reply : t.submit}
            </button>
          </div>
          <p className='text-xs text-gray-500 dark:text-gray-400'>
            {t.emailNote}
          </p>
        </form>
      </section>

      {notice && (
        <div className='rounded-md border border-green-200 bg-green-50 p-3 text-sm text-green-700 dark:border-green-900 dark:bg-green-950 dark:text-green-200'>
          {notice}
        </div>
      )}

      {error && (
        <div className='flex items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950 dark:text-red-200'>
          <span>{error}</span>
          <button
            type='button'
            className='underline'
            onClick={() => {
              void loadComments()
            }}
          >
            {t.retry}
          </button>
        </div>
      )}

      <section>
        {loading ? (
          <div className='space-y-3'>
            {[0, 1, 2].map(item => (
              <div
                key={item}
                className='h-20 animate-pulse rounded-md bg-gray-100 dark:bg-gray-800'
              />
            ))}
          </div>
        ) : visibleRoots.length ? (
          <>
            <div>{visibleRoots.map(comment => renderComment(comment))}</div>
            {visibleRootCount < commentTree.length && (
              <button
                type='button'
                className='mt-4 w-full rounded-md border border-gray-300 px-4 py-2 text-sm hover:bg-gray-50 dark:border-gray-700 dark:hover:bg-gray-800'
                onClick={() =>
                  setVisibleRootCount(count => count + ROOT_PAGE_SIZE)
                }
              >
                {t.moreComments}
              </button>
            )}
          </>
        ) : (
          <p className='rounded-md border border-dashed border-gray-300 py-8 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400'>
            {t.empty}
          </p>
        )}
      </section>
    </div>
  )
}

export default NotionComments
