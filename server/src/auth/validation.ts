import { Buffer } from 'node:buffer'
import { z } from 'zod'

const emailSchema = z
  .string()
  .trim()
  .max(254, 'Email không hợp lệ.')
  .email('Vui lòng nhập email hợp lệ.')
  .transform((email) => email.toLowerCase())

export const registrationSchema = z
  .object({
    username: z
      .string()
      .trim()
      .min(3, 'Tên tài khoản cần ít nhất 3 ký tự.')
      .max(24, 'Tên tài khoản tối đa 24 ký tự.')
      .regex(/^[a-zA-Z0-9_]+$/, 'Tên tài khoản chỉ được chứa chữ, số và dấu gạch dưới.')
      .transform((username) => username.toLowerCase()),
    email: emailSchema,
    password: z
      .string()
      .min(10, 'Mật khẩu cần ít nhất 10 ký tự.')
      .max(72, 'Mật khẩu tối đa 72 ký tự.')
      .refine(
        (password) => Buffer.byteLength(password, 'utf8') <= 72,
        'Mật khẩu không được vượt quá 72 byte UTF-8.',
      ),
  })
  .strict()

export const loginSchema = z
  .object({
    email: emailSchema,
    password: z
      .string()
      .min(1, 'Vui lòng nhập mật khẩu.')
      .max(72, 'Mật khẩu không hợp lệ.')
      .refine((password) => Buffer.byteLength(password, 'utf8') <= 72, 'Mật khẩu không hợp lệ.'),
  })
  .strict()

export type RegistrationInput = z.infer<typeof registrationSchema>
export type LoginInput = z.infer<typeof loginSchema>
