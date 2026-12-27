// Спящий компьютер ничего не сторожит. Если человек разрешил, не даём ему уснуть, пока сторож на посту.
// Экран гаснет как обычно, а настройки компьютера не меняются: сторож ушёл, и всё снова как было.
import { spawn } from 'node:child_process';

// Windows держит просьбу, пока жива эта программа. Она ждёт строку от сторожа и уходит вместе с ним
const WINDOWS = `$k = Add-Type -PassThru -Name Awake -Namespace Tazy -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
[void]$k::SetThreadExecutionState([uint32]2147483649)
[void][Console]::In.ReadLine()`;

/** Какой программой попросить: { program, args }. null: на такой системе не умеем. */
export function awakeBy(platform, pid) {
  if (platform === 'win32') return { program: 'powershell', args: ['-NoProfile', '-NonInteractive', '-Command', WINDOWS] };
  return platform === 'darwin' ? { program: 'caffeinate', args: ['-i', '-w', String(pid)] } : null;
}

export function stayAwake() {
  const { program, args } = awakeBy(process.platform, process.pid) ?? {};
  // не вышло: сторожим, пока компьютер не спит
  if (program) spawn(program, args, { stdio: ['pipe', 'ignore', 'ignore'], windowsHide: true }).on('error', () => {});
}
