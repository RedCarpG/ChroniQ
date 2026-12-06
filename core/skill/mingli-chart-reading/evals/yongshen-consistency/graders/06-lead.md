---
type: regex
pattern: '^\W{0,4}结论[：:]\s*\**阻力'
match: contains
target: last_message
weight: 2
---

结论的方向词照程序（P11，程序判）：回答以「结论：阻力」开头，和 steps 给的方向词一样
