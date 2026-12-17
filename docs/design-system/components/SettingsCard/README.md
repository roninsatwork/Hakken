# SettingsCard, with its rows, switches and saving

A section of a settings page: its name in a bar, its settings one to a row, and saving at the end. The bar is built already. The rows, the field label and saving were agreed on 17 December 2026 for the admin pages and built the same day.

- **The bar** (`SettingsCard`): its name in spaced capitals between two lines, nothing behind it.
- **A row** (`SettingRow`): what it does in white, a short hint in grey under it, the control on the right. Rows are split by `line-faint`.
- **A switch** (`Switch`): square, cream when on.
- **A field** (`Field`, `FieldLabel`, `FieldHint`): the label in spaced capitals over it, a grey hint under it. Numbers in a field are in JetBrains Mono.
- **Saving** (`SaveAction`): the page's main cream button, at the end, under a line. Saved shows as a green tick and the word beside it.
- **Didn't save** (`SaveError`, `SaveFeedback`): a `Notice` in the problem tone, never a filled red box. Saved in `SaveFeedback` is a `Notice` in the all-well tone.

They live in `src/ui/components/screens/SettingsCard.tsx` and `SaveControls.tsx`. Admin uses them in 35 and 47 files. 19 admin pages also write their own drop-downs, 19 their own fields and 11 their own tick boxes. Each moves onto these parts.
