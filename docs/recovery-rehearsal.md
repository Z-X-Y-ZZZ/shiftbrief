# 关闭后离线恢复：先辨内容，再确认手头确实有副本

ShiftBrief 不会自动存盘或同步。打开一个 JSON 只会把该刻读取的内容放进当前标签的内存。应用无法获知来源后来被移动、替换或删除。关页前请留下一份**能重新打开、且内容与当前记录一致**的 JSON。

## 1. 文件名、大小、时间都一样？先看内容

在两个不同文件夹保留同一标题的两次导出。重新打开离线 HTML，点 **Import JSON → Inspect selected JSON contents**，检查本次需要的责任人或记录。预览本身不载入；选错时点 **Keep current brief** 或按 Escape。读到正确内容再点 **Replace brief**。相同的文件名、大小、时间，甚至同样的任务数，都不能说明选的是更新的备份。

可直接导入 `examples/same-name/older/water-gallery.json` 和 `examples/same-name/newer/water-gallery.json` 试手；打开内容后找 Avery 与 Blake。不要用这两份合成记录替换你的真实工作。

独立实测两份下载具有同名、同样大小、同修改时间，只有责任人从 Avery 变成 Blake。旧 RC2 的冷启动预览一模一样；新候选在加载前可读取实际责任人。两版都只有明确确认才替换，不是缓存串盘或静默覆盖。

## 2. 只看到内存中的导入快照？核对留存副本

如果仍持有原来那份文件，**实际打开它，看内容与此页一致**，再点 **I checked the retained JSON matches this brief**。应用不会替你读取、比较或监控磁盘。只看路径或时间不够。有修改或未提交的编辑时，不能用旧文件核对；先保存编辑，再 **Export JSON**，打开实际下载文件核对内容，才点 **I verified the JSON copy**。如果来自临时目录、移动盘或来源已经不在，请采用重新导出。

演练在 Chromium 离线 file:// 完成：真实导出 539 字节，读取到导入预览后让测试源消失。RC2 确实恢复了内容，但显示“没有更改”并静默关闭，重开空白。新候选把它标为内存快照，正常关闭触发提示；取消关闭、导出并核对后，重开可从新副本恢复，读回的字节与原件相同。损坏的 JSON 不会替换已载入的业务记录。

如果替换尚未核对的快照，会先提示保留风险。确认替换后只有当前标签的一次撤销，不能当作磁盘备份；刷新或关闭就消失。不要依赖浏览器必定弹窗，尤其强制关页、异常停机和移动端。没有自动存储、第二次文件读取、推断新旧或实时文件监视。

## 复验

使用已安装的 Node 22+、Playwright 和 Chromium，从解压目录运行（可设 `CHROMIUM_PATH`）：

```sh
node examples/missing-source.cjs shiftbrief.html hardened
```

该脚本只删除自己临时目录里的合成源文件。原 RC2 的同一探针使用 `rc2` 参数。另一组需要 Python Playwright，从一个新目录运行 `python3 /path/to/cold-files.py /path/to/shiftbrief.html result.json expect-visible-detail`（旧版留空最后一项）。公版复验摘要见[验证范围](verification.md)，原始历史测试日志不随源代码分发。测试仅在 Linux Chromium 158.0.8127.0 中运行，包括实际新浏览器档案、文件选择器、下载和关闭；未验证 Firefox、Safari、手机实机或正式业务部署。
