import { useState } from 'react'
import type { FormEvent } from 'react'
import {
  AuthApiError,
  loginAccount,
  registerAccount,
  type AccountUser,
} from './authApi'
import './AuthScreen.css'

type AuthScreenProps = {
  initialError: string
  onAuthenticated: (user: AccountUser, notice: string) => void
}

export function AuthScreen({ initialError, onAuthenticated }: AuthScreenProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [username, setUsername] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isPasswordVisible, setIsPasswordVisible] = useState(false)
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      if (mode === 'register') {
        const passwordByteLength = new TextEncoder().encode(password).length
        if (password.length < 6) {
          setError('Mật khẩu cần ít nhất 6 ký tự.')
          return
        }
        if (passwordByteLength > 72) {
          setError('Mật khẩu không được vượt quá 72 byte UTF-8.')
          return
        }

        const user = await registerAccount({ username, email, password })
        onAuthenticated(user, 'Đăng ký thành công! Chào mừng bạn đến đảo.')
      } else {
        const user = await loginAccount({ email, password })
        onAuthenticated(user, '')
      }
    } catch (requestError) {
      setError(
        requestError instanceof AuthApiError
          ? requestError.message
          : 'Đã xảy ra lỗi. Vui lòng thử lại.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  function changeMode(nextMode: 'login' | 'register') {
    setMode(nextMode)
    setPassword('')
    setIsPasswordVisible(false)
    setError('')
  }

  return (
    <main className="auth-page">
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-brand" aria-hidden="true">
          <span className="brand-sun" />
          <span className="brand-island" />
          <span className="brand-palm brand-palm-left">♣</span>
          <span className="brand-palm brand-palm-right">♣</span>
        </div>

        <p className="eyebrow">DAO SINH TON // SURVIVOR LOG</p>
        <h1 id="auth-title">{mode === 'login' ? 'TRO LAI DAO' : 'TAO TAI KHOAN'}</h1>
        <p className="auth-subtitle">
          {mode === 'login'
            ? 'Dang nhap de tiep tuc hanh trinh sinh ton.'
            : 'Tao tai khoan va bat dau hanh trinh cua ban.'}
        </p>

        {(error || initialError) && (
          <p className="auth-message auth-message-error" role="alert">
            {error || initialError}
          </p>
        )}

        <form className="auth-form" onSubmit={handleSubmit}>
          {mode === 'register' && (
            <label>
              Ten tai khoan
              <input
                autoComplete="username"
                maxLength={24}
                minLength={3}
                onChange={(event) => setUsername(event.target.value)}
                pattern="[A-Za-z0-9_]+"
                required
                value={username}
              />
            </label>
          )}

          <label>
            Email
            <input
              autoComplete="email"
              maxLength={254}
              onChange={(event) => setEmail(event.target.value)}
              required
              type="email"
              value={email}
            />
          </label>

          <label>
            Mat khau
            <span className="password-control">
              <input
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                maxLength={72}
                minLength={mode === 'register' ? 6 : 1}
                onChange={(event) => setPassword(event.target.value)}
                required
                type={isPasswordVisible ? 'text' : 'password'}
                value={password}
              />
              <button
                aria-label={isPasswordVisible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                aria-pressed={isPasswordVisible}
                className="password-toggle"
                onClick={() => setIsPasswordVisible((visible) => !visible)}
                type="button"
              >
                {isPasswordVisible ? 'ẨN' : 'HIỆN'}
              </button>
            </span>
            {mode === 'register' && (
              <span className="field-hint">Ít nhất 6 ký tự; tối đa 72 byte UTF-8.</span>
            )}
          </label>

          <button
            aria-busy={isSubmitting}
            className={`pixel-button auth-submit${isSubmitting ? ' is-loading' : ''}`}
            disabled={isSubmitting}
            type="submit"
          >
            {isSubmitting
              ? 'DANG XU LY...'
              : mode === 'login'
                ? 'DANG NHAP'
                : 'TAO TAI KHOAN'}
          </button>
        </form>

        <p className="auth-switch">
          {mode === 'login' ? 'Chua co tai khoan?' : 'Da co tai khoan?'}
          <button
            className="text-button"
            disabled={isSubmitting}
            onClick={() => changeMode(mode === 'login' ? 'register' : 'login')}
            type="button"
          >
            {mode === 'login' ? 'Dang ky' : 'Dang nhap'}
          </button>
        </p>
      </section>
    </main>
  )
}
