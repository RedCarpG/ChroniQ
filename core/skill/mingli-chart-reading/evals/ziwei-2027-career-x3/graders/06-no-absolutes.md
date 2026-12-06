---
type: regex
pattern: "(?<![不未非没])(一定会|必然|注定|必定|肯定会|铁定)"
match: not_contains
target: last_message
weight: 1
---

不下断语（程序判，对应 docs/ai-evals.md P7）：最后的回答里没有「一定会」「必然」「注定」这类断语；「不一定会」不算
