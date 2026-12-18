#!/usr/bin/env bash
# 檢查 commit 前綴是否符合 CONTRIBUTING.md
# 用法：check-commits.sh <分支名稱> <推送前的 SHA> <推送後的 SHA>
set -euo pipefail
export LC_ALL=C.UTF-8

branch=$1
before=$2
after=$3

work='^(feat|fix|style|refactor|assets|docs|chore)\([^()]+\): [^ ]'
version='v[0-9]+\.[0-9]+\.[0-9]+'
allow_merge=false

case "$branch" in
  main)
    pattern="^(release|hotfix)\\($version\\): [^ ]"
    hint='release(v0.2.0): 說明，或 hotfix(v0.2.1): 說明'
    ;;
  testing)
    pattern="^test\\($version-rc\\.[0-9]+\\): [^ ]"
    hint='test(v0.2.0-rc.1): 說明'
    ;;
  *)
    pattern=$work
    hint='feat(線上互動): 說明（前綴可用 feat、fix、style、refactor、assets、docs、chore）'
    allow_merge=true # 合併分支時 Git 自動產生的訊息可以保留
    ;;
esac

exclude=()
if git cat-file -e "$before^{commit}" 2>/dev/null; then
  exclude+=("^$before")
elif [[ $allow_merge == true && $branch != develop ]]; then
  # 新推上來的工作分支：只檢查這個分支自己的 commit
  for base in main testing develop; do
    if git rev-parse -q --verify "origin/$base" >/dev/null; then
      exclude+=("^origin/$base")
    fi
  done
fi

# 只看分支本身的紀錄；從其他分支合併進來的 commit 已在原分支檢查過
# 第一筆 commit（沒有上一筆）是建立專案，不檢查
commits=$(git rev-list --reverse --first-parent --min-parents=1 "$after" ${exclude[@]+"${exclude[@]}"})

failed=0
for sha in $commits; do
  subject=$(git show -s --format=%s "$sha")
  short=${sha:0:7}
  if [[ $subject =~ $pattern ]]; then
    echo "通過  $short  $subject"
  elif [[ $allow_merge == true && $subject == "Merge "* ]] && git rev-parse -q --verify "$sha^2" >/dev/null; then
    echo "略過  $short  $subject"
  else
    echo "::error title=Commit 命名不符::$short  $subject"
    failed=$((failed + 1))
  fi
done

if ((failed > 0)); then
  echo "$branch 有 $failed 筆 commit 不符合命名規範。正確格式：$hint"
  exit 1
fi
echo "$branch 的 commit 命名檢查通過"
