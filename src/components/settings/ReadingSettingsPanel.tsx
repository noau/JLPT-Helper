import { Segmented } from '../ui/Chip'
import { Toggle } from '../ui/Toggle'
import {
  FONT_SIZE_OPTIONS,
  THEME_OPTIONS,
  useProgress,
  type FontSizeStep,
  type ThemePreference,
} from '../../store/progress'

const THEME_LABELS: Record<ThemePreference, string> = {
  light: '浅色',
  dark: '深色',
  system: '跟随系统',
}

const FONT_SIZE_LABELS: Record<FontSizeStep, string> = {
  sm: '小',
  md: '标准',
  lg: '大',
  xl: '特大',
}

export function ReadingSettingsPanel() {
  const settings = useProgress((state) => state.settings)
  const setSetting = useProgress((state) => state.setSetting)

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-2 text-xs text-fg-muted">外观</div>
        <Segmented
          label="外观"
          value={settings.theme}
          onChange={(value) => setSetting('theme', value)}
          options={THEME_OPTIONS.map((value) => ({ value, label: THEME_LABELS[value] }))}
        />
      </div>

      <div>
        <div className="mb-2 text-xs text-fg-muted">字号</div>
        <Segmented
          label="字号"
          value={settings.fontSize}
          onChange={(value) => setSetting('fontSize', value)}
          options={FONT_SIZE_OPTIONS.map((value) => ({ value, label: FONT_SIZE_LABELS[value] }))}
        />
      </div>

      <div>
        <div className="mb-1 text-xs text-fg-muted">阅读</div>
        <Toggle
          label="显示振假名"
          description="日语汉字上方的读音标注"
          checked={settings.showFurigana}
          onChange={(value) => setSetting('showFurigana', value)}
        />
        <Toggle
          label="显示中文"
          description="关闭后只显示英文原文"
          checked={settings.showZh}
          onChange={(value) => setSetting('showZh', value)}
        />
      </div>
    </div>
  )
}
