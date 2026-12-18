# 双班交接演练：同一个标题，不一定是同一份备份

**先保住最新一份。** 把已经下载并核对过的 JSON 按班次或 UTC 时间另存，例如 `01-night-harbor-pump.json` 和 `02-morning-harbor-pump.json`。ShiftBrief 默认只按标题生成文件名；不要凭文件名、标题或任务数量断定哪个更新。浏览器下载提示或 Markdown 预览都不是备用 JSON。

## 五分钟手动验收

1. 在两个标签打开同一个 `shiftbrief.html` 文件。两个标签应从空白开始，互相不更新。用 **Import JSON** 在标签 A 打开 `examples/two-shift/01-night-harbor-pump.json`，标签 B 打开 `02-morning-harbor-pump.json`，各自按 **Replace brief** 确认。两个标题一样；A 是 **Night / BLUE**，B 是 **Morning / ORANGE**。
2. 在 B 打开时间线第一个事件的 **Edit**，把备注改成先不要保存的字样。再次选择夜班 JSON。预览显示传入班次和当前班次、变化的区域，以及「不能判断新旧」的提示；它没有替换 B。按 **Keep current brief**，备注仍在。
3. 再选择夜班 JSON，这次刻意按 **Replace brief**。看到夜班内容后，按 **Restore previous brief → Restore this brief**，确认回到早班且未提交备注仍在。不要顺手刷新：撤销只属于当前标签，刷新或关闭会丢掉撤销状态。
4. 按 **Save event → Export JSON**，打开已下载的文件核对班次、备注，然后才按 **I verified the JSON copy**，并保留明确的新文件名。关闭或刷新后页面从空白开始。导入旧文件只会得到旧内容；导入刚核对的新备份才能继续编辑新版。两份原 JSON 都不会被导入、撤销或刷新改写。

不要拿被分享过的明文 JSON 演练真实敏感事项。浏览器是否弹出离开提示取决于环境，尤其强制关闭时不能依赖提示。此演练没有启用本地自动保存、同步、合并或按时间判断新旧。

## What was verified

In real offline Chromium on Linux (`file://` in two tabs), the same incident title and record counts produced two different backups with the same suggested filename. RC1 previewed the filename, title and counts but did not distinguish the outgoing shifts or disclose differing sections. This was not a silent replacement: **Keep current brief** was focused and explicit confirmation was required. RC2 fixes the ambiguity, not automatic version tracking. It does not trust copied file dates or change the JSON schema.

The test exercised the file chooser, persisted two real downloads, checked parsed fields and raw bytes, canceled an import, deliberately replaced then restored an unsaved timeline edit, canceled real before-unload prompts, and reopened a blank tab to verify restoration from the old and latest files. No HTTP requests or page errors occurred. The public source includes the synthetic fixtures and replay, not the older build logs. See [current verification limits](verification.md). The fixture exports are synthetic and unchanged between the two versions.

With Node 22+, Playwright and Chromium available, replay from this archive's root:

```sh
node examples/two-shifts.mjs shiftbrief.html fresh-two-tabs rc2
```

Use a new directory name. `CHROMIUM_PATH` may select an already available Chromium binary. The test starts an offline context. Measured on Linux, Node 24.24.0, Chromium 158.0.8127.0. No Safari, Firefox, mobile, concurrent collaboration, or production team testing was done.
