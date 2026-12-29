# Пёс на рабочем столе Windows: ни окна, ни рамки, только он сам и облачко со словами. Его зовёт ночной сторож, npm run guard.
# Рисунок и слова приходят от сторожа строками JSON. Сам этот файл ничего не читает, не хранит и в интернет не ходит.
# Файл сохранён с меткой UTF-8 (BOM), иначе Windows не прочитает русские буквы.
param([string]$Picture) # для проверки: нарисовать в картинку и выйти, на экране ничего не появится

$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationFramework, PresentationCore, WindowsBase
$wide = 392; $high = 640; $size = 1.3 # место под пса с облачком и во сколько раз пёс больше рисунка
$feet = $wide - 112 # где стоят лапы

function Brush($color) { [Windows.Media.BrushConverter]::new().ConvertFrom($color) }
# Русские буквы отдаём кодами, как и получаем: кодировка консоли бывает любой
function Tell($word) {
  $safe = -join ($word.ToCharArray() | ForEach-Object { if ([int]$_ -gt 126) { '\u{0:x4}' -f [int]$_ } else { $_ } })
  [Console]::Out.WriteLine($safe); [Console]::Out.Flush()
}

# --- Рисунок ---
$canvas = [Windows.Controls.Canvas]@{ Width = $wide; Height = $high }
$dog = [Windows.Controls.Canvas]@{ Cursor = 'Hand' }
$breath = [Windows.Media.ScaleTransform]::new(1, 1); $wag = [Windows.Media.RotateTransform]::new(0)
$place = [Windows.Media.TransformGroup]::new()
foreach ($step in $breath, [Windows.Media.ScaleTransform]::new(-$size, $size), [Windows.Media.TranslateTransform]::new($feet, $high - 6)) { $place.Children.Add($step) } # минус: пёс смотрит влево, на середину экрана
$dog.RenderTransform = $place
[void]$canvas.Children.Add($dog)
$shapes = @{}

function Layer($data, $color, $turn, [switch]$edge) {
  if (-not $shapes[$data]) { $shapes[$data] = [Windows.Media.Geometry]::Parse("F1 $data"); $shapes[$data].Freeze() }
  $path = [Windows.Shapes.Path]@{ Data = $shapes[$data]; Fill = Brush $color; StrokeLineJoin = 'Round' }
  if ($edge) { $path.Stroke = Brush $color; $path.StrokeThickness = 3.4 }
  if ($turn) { $path.RenderTransform = $turn }
  [void]$dog.Children.Add($path)
}

# Светлая кайма, как у наклейки: чёрного пса видно и на тёмных обоях.
function Draw($item) {
  $dog.Children.Clear()
  $turn = $null
  if ($item.joint) { $wag.CenterX = $item.joint[0]; $wag.CenterY = $item.joint[1]; $turn = $wag }
  $parts = @(@('coat', $null), @('light', $null), @('dark', $null), @('collar', $null))
  if ($item.tail) { Layer $item.tail '#ffffff' $turn -edge }
  foreach ($part in $parts) { if ($item.($part[0])) { Layer $item.($part[0]) '#ffffff' $null -edge } }
  if ($item.tail) { Layer $item.tail $art.colors.coat $turn }
  foreach ($part in $parts) { if ($item.($part[0])) { Layer $item.($part[0]) $art.colors.($part[0]) $null } }
}

# --- Облачко ---
$bubble = [Windows.Controls.Grid]@{ Visibility = 'Hidden'; Width = 316 }
$bubble.Effect = [Windows.Media.Effects.DropShadowEffect]@{ BlurRadius = 18; ShadowDepth = 3; Opacity = 0.28; Direction = 270 }
$words = [Windows.Controls.StackPanel]::new()
$tail = [Windows.Shapes.Path]@{ Data = [Windows.Media.Geometry]::Parse('M0 0L26 0L20 17z'); Fill = Brush '#ffffff'; HorizontalAlignment = 'Left'; VerticalAlignment = 'Bottom'; Margin = '150,0,0,-15' }
$tip = 14 + 20 # облачко стоит на 14 правее края, а кончик хвостика на 20 правее его начала
[void]$bubble.Children.Add($tail)
[void]$bubble.Children.Add([Windows.Controls.Border]@{ Background = Brush '#ffffff'; CornerRadius = 16; Padding = '18,14,18,16'; Child = $words })
[void]$canvas.Children.Add($bubble)

function Line($text, $weight, $color, $points) {
  [void]$words.Children.Add([Windows.Controls.TextBlock]@{ Text = $text; FontFamily = 'Segoe UI'; FontWeight = $weight; Foreground = Brush $color; FontSize = $points; TextWrapping = 'Wrap'; Margin = '0,0,0,3' })
}

function Button($word, $title, $main) {
  $text = [Windows.Controls.TextBlock]@{ Text = $title; FontFamily = 'Segoe UI'; FontWeight = 'SemiBold'; FontSize = 13.5; Foreground = Brush $(if ($main) { '#ffffff' } else { '#15181e' }) }
  $button = [Windows.Controls.Border]@{ Child = $text; Cursor = 'Hand'; Tag = $word; CornerRadius = 8; Padding = '14,7,14,8'; Margin = '0,6,8,0'; BorderThickness = 1; BorderBrush = Brush $(if ($main) { '#15181e' } else { '#c9ced6' }); Background = Brush $(if ($main) { '#15181e' } else { '#ffffff' }) }
  $button.Add_MouseLeftButtonUp({ param($it) if ("$($it.Tag)".StartsWith('ask:')) { $script:asking = $true } else { Hush }; Tell $it.Tag })
  $button
}

# --- Вопрос прямо со стола: печатаем в облачке, Enter отправляет ---
$script:asking = $false # человек разговаривает с псом: под ответом оставляем место для следующего вопроса
$field = [Windows.Controls.TextBox]@{ BorderThickness = 0; Background = Brush 'Transparent'; FontFamily = 'Segoe UI'; FontSize = 14; Foreground = Brush '#15181e'; MaxLength = 300 }
[Windows.Automation.AutomationProperties]::SetName($field, 'Вопрос псу')
$hint = [Windows.Controls.TextBlock]@{ Text = 'Спросите что угодно'; FontFamily = 'Segoe UI'; FontSize = 14; Foreground = Brush '#7a828f'; IsHitTestVisible = $false; Margin = '3,0,0,0' }
$inner = [Windows.Controls.Grid]::new(); [void]$inner.Children.Add($hint); [void]$inner.Children.Add($field)
$box = [Windows.Controls.Border]@{ Child = $inner; CornerRadius = 8; BorderThickness = 1; BorderBrush = Brush '#c9ced6'; Padding = '9,7,9,8'; Margin = '0,8,0,2' }
$field.Add_TextChanged({ $hint.Visibility = if ($field.Text) { 'Hidden' } else { 'Visible' }; if ($field.Text) { $script:until = 0 } }) # пока печатают, облачко не исчезнет
$field.Add_KeyDown({ param($it, $key)
  if ($key.Key -eq 'Escape') { return Hush }
  if ($key.Key -ne 'Return' -or -not $field.Text.Trim()) { return }
  $question = $field.Text.Trim() -replace '\s+', ' '; $field.Text = ''
  $script:until = $script:tick + 250; Tell "ask:$question"
})
function Ask {
  $script:asking = $true; Pose 'sit'; $script:until = $script:tick + 750
  Speak @{ title = 'Слушаю вас'; buttons = @(@{ word = 'app'; title = 'Открыть приложение' }) }
}

function Speak($news) {
  $words.Children.Clear()
  $typing = $script:asking -and -not $news.stay
  if ($news.title) { Line $news.title 'Bold' '#15181e' 16 }
  if ($news.text) { Line $news.text 'Normal' '#5a6270' 14 }
  if ($typing) { [void]$words.Children.Add($box) }
  if ($news.buttons) {
    $row = [Windows.Controls.WrapPanel]@{ Margin = '0,2,0,0' }
    foreach ($item in $news.buttons) { [void]$row.Children.Add((Button $item.word $item.title ($row.Children.Count -eq 0 -and -not $typing))) }
    [void]$words.Children.Add($row)
  }
  $tail.Margin = [Windows.Thickness]::new($feet - $art.poses.($script:now).w / 2 * $size - 12 - $tip, 0, 0, -15) # хвостик смотрит на пасть
  foreach ($part in $words, $words.Parent, $bubble) { $part.InvalidateMeasure() } # иначе высота останется от прошлого ответа
  $bubble.Measure([Windows.Size]::new($bubble.Width, $high))
  [Windows.Controls.Canvas]::SetLeft($bubble, 14)
  [Windows.Controls.Canvas]::SetTop($bubble, $high - 176 - $bubble.DesiredSize.Height)
  $bubble.Visibility = 'Visible'
  if ($typing -and $window) { [void]$window.Activate(); [void]$field.Focus() }
}
function Hush { $script:asking = $false; $script:until = 0; $bubble.Visibility = 'Hidden'; Quiet; Pose 'sit' }

# --- Что пёс делает сейчас ---
$script:tick = 0; $script:until = 0; $script:idle = 0; $script:run = 0; $script:now = ''
function Pose($name) { if ($script:now -ne $name) { $script:now = $name; Draw $art.poses.$name }; $script:idle = 0 }

function Hear($line) {
  $news = $line | ConvertFrom-Json
  switch ($news.kind) {
    'art' { $script:art = $news; Pose 'sit' }
    'calm' { Hush }
    'ask' { Ask } # открыть место для вопроса, как будто на пса нажали
    'front' { [void](New-Object -ComObject WScript.Shell).AppActivate('Тазы') } # окно приложения поверх остальных
    'sniff' { if ($bubble.Visibility -ne 'Visible') { Pose 'sniff'; $script:until = $script:tick + 24 } }
    'say' {
      Pose $news.pose; Speak $news
      $script:until = if ($news.stay) { 0 } else { $script:tick + $news.ms / 80 }
      if ($player -and $news.sound) { Quiet; $script:tape = $news.sound; $player.Open([Uri]$news.sound); $player.Play() }
    }
  }
}

if ($Picture) {
  while ($line = [Console]::In.ReadLine()) { Hear $line }
  $area = [Windows.Size]::new($wide, $high)
  $canvas.Measure($area); $canvas.Arrange([Windows.Rect]::new($area)); $canvas.UpdateLayout()
  $image = [Windows.Media.Imaging.RenderTargetBitmap]::new($wide * 2, $high * 2, 192, 192, [Windows.Media.PixelFormats]::Pbgra32)
  $image.Render($canvas)
  $coder = [Windows.Media.Imaging.PngBitmapEncoder]::new(); $coder.Frames.Add([Windows.Media.Imaging.BitmapFrame]::Create($image))
  $file = [IO.File]::Create($Picture); $coder.Save($file); $file.Close()
  exit
}

# --- Голос. По умолчанию молчит, включают его в меню пса. Готовую запись присылает сторож ---
# В записи могут быть суммы, поэтому договорил, и файл сразу стираем. Проигрыватель отпускает его не сразу, для этого и нужен список trash
$player = $null; $script:tape = ''; $trash = [Collections.ArrayList]::new()
function Quiet { if ($script:tape) { $player.Close(); [void]$trash.Add($script:tape); $script:tape = '' } }
function Sweep {
  foreach ($file in @($trash)) { Remove-Item $file -ErrorAction SilentlyContinue; if (-not (Test-Path $file)) { $trash.Remove($file) } }
}
try { $player = [Windows.Media.MediaPlayer]::new(); $player.Add_MediaEnded({ Quiet }) } catch { $player = $null }

# --- Окно, которого не видно ---
$window = [Windows.Window]@{ Title = 'Пёс на столе'; WindowStyle = 'None'; AllowsTransparency = $true; Background = Brush 'Transparent'; Topmost = $true; ShowInTaskbar = $false; ShowActivated = $false; ResizeMode = 'NoResize'; Width = $wide; Height = $high; Content = $canvas }
$desk = [Windows.SystemParameters]::WorkArea
$home_ = $desk.Right - $wide; $window.Left = $desk.Right; $window.Top = $desk.Bottom - $high

$menu = [Windows.Controls.ContextMenu]::new()
$open = [Windows.Controls.MenuItem]@{ Header = 'Открыть приложение' }; $open.Add_Click({ Tell 'app' })
$talk = [Windows.Controls.MenuItem]@{ Header = 'Спросить голосом' }; $talk.Add_Click({ Tell 'press' })
$aloud = [Windows.Controls.MenuItem]@{ Header = 'Говорить вслух'; IsCheckable = $true; IsEnabled = [bool]$player }
$aloud.Add_Click({ if ($aloud.IsChecked) { Tell 'loud' } else { Quiet; Tell 'mute' } })
$leave = [Windows.Controls.MenuItem]@{ Header = 'Убрать пса со стола' }; $leave.Add_Click({ Tell 'leave'; $window.Close() })
foreach ($item in $open, $talk, $aloud, $leave) { [void]$menu.Items.Add($item) }
$dog.ContextMenu = $menu
$dog.Add_MouseLeftButtonDown({ # перетащили, значит переставили, а просто нажали, значит позвали
  $from = $window.Left, $window.Top
  $window.DragMove()
  if ([Math]::Abs($window.Left - $from[0]) + [Math]::Abs($window.Top - $from[1]) -lt 4) { if ($script:asking) { Hush } else { Ask } }
})

# Строки от сторожа читает отдельный поток, чтобы пёс не замирал. Сторож закрылся, и пёс уходит вместе с ним.
$mail = [Collections.Queue]::Synchronized([Collections.Queue]::new())
$ear = [PowerShell]::Create().AddScript({ param($mail, $in) while ($null -ne ($line = $in.ReadLine())) { $mail.Enqueue($line) }; $mail.Enqueue('') }).AddArgument($mail).AddArgument([Console]::In)
[void]$ear.BeginInvoke()

$timer = [Windows.Threading.DispatcherTimer]@{ Interval = [TimeSpan]::FromMilliseconds(80) }
$timer.Add_Tick({
  while ($mail.Count) { $line = $mail.Dequeue(); if ($line) { Hear $line } else { $window.Close(); return } }
  if (-not $art) { return }
  $script:tick++; $script:idle++
  if ($trash.Count) { Sweep }
  if ($window.Left -gt $home_ -and -not $script:run) { # вбегает из-за края экрана
    $window.Left = [Math]::Max($home_, $window.Left - 26); Draw $art.gallop[$script:tick % $art.gallop.Count]
    if ($window.Left -le $home_) { $script:run = 1; $script:now = ''; Pose 'sit' }
    return
  }
  if ($script:until -and $script:tick -ge $script:until) { Hush }
  if ($script:now -eq 'sit' -and $script:idle -gt 750) { Pose 'rest' } # минуту ничего не происходит: лёг, но слушает
  $lively = if ($script:now -eq 'bark') { 9 } else { 4 }
  $wag.Angle = $lively * [Math]::Sin($script:tick * $(if ($script:now -eq 'bark') { 0.9 } else { 0.25 }))
  $breath.ScaleY = 1 + 0.012 * [Math]::Sin($script:tick * 0.12)
})
$timer.Start()
[void]$window.ShowDialog()
Quiet; if ($trash.Count) { Start-Sleep -Milliseconds 300; Sweep }
exit
