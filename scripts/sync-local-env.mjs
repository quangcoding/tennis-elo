import { execSync } from 'node:child_process'
import { writeFileSync } from 'node:fs'
import process from 'node:process'

let rawOutput
try {
  rawOutput = execSync('npx supabase status -o json', {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  })
} catch (error) {
  console.error(
    'Không lấy được trạng thái Supabase local. Hãy chắc chắn Docker đang chạy và đã chạy `npm run db:start`.',
  )
  if (error instanceof Error && 'stderr' in error && error.stderr) {
    console.error(String(error.stderr).trim())
  }
  process.exit(1)
}

const jsonStart = rawOutput.indexOf('{')
if (jsonStart === -1) {
  console.error('Không phân tích được JSON từ `supabase status -o json`:', rawOutput)
  process.exit(1)
}

const status = JSON.parse(rawOutput.slice(jsonStart))
const apiUrl = status.API_URL
const publishableKey = status.PUBLISHABLE_KEY || status.ANON_KEY

if (!apiUrl || !publishableKey) {
  console.error('Thiếu API_URL hoặc PUBLISHABLE_KEY trong kết quả `supabase status -o json`.')
  process.exit(1)
}

const envContent = [
  '# Tự động sinh bởi `npm run db:env` từ local Supabase CLI (gitignored qua `*.local`)',
  `VITE_SUPABASE_URL=${apiUrl}`,
  `VITE_SUPABASE_PUBLISHABLE_KEY=${publishableKey}`,
  '',
].join('\n')

writeFileSync('.env.development.local', envContent, 'utf8')
console.log(`Đã cập nhật .env.development.local -> ${apiUrl}`)
if (status.STUDIO_URL) {
  console.log(`Supabase Studio local: ${status.STUDIO_URL}`)
}
