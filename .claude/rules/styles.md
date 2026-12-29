---
paths:
  - "src/runtime/scss/**"
---

# 스타일 규칙

- `editor.scss`(에디터)와 `viewer.scss`(뷰어)가 `var/_block.scss`의 `blockStyle`과 `var/_style.scss`의 `NodeStyle`을 공유한다. 블록/데코레이션 스타일은 두 곳 모두에서 확인한다.
- 편집 전용 스타일(placeholder 등)은 `@if $isEdit == "true"` 안에 작성한다.
- 색상은 `_base.scss`의 `--editor-*` 변수를 사용하고, 추가할 때는 `[data-theme="white"]`와 `[data-theme="dark"]` 양쪽에 정의한다.
