# Changelog

플러그인(`.claude-plugin/plugin.json`)의 버전 기준이다. 스킬·MCP 서버·수록 데이터가 바뀌면 버전을 올리고 이 파일에 항목을 추가한다(`tools/test-playbook.js`가 확인한다).

## 0.2.0 - 2026-11-30

- 스킬에 제안 모드 추가: "어떤 API를 쓰는 게 좋은지" 같은 선택 질문에 후보 확인, 제약·릴리스 비교, 검증된 매니페스트까지 안내한다.
- `references/recommendations.md` 시나리오 플레이북(노출, 네트워크 정책, 워크로드, 쿼터·SCC, 이미지 미러, 노드 설정, 모니터링, 스토리지, OLM)과 기계가 읽는 `recommendations.json` 추가.
- 플레이북 후보를 4개 릴리스 카탈로그와 대조하는 `tools/test-playbook.js` 추가(PR·주간 갱신 CI에서 실행).
- `validate_manifest` 응답에 `notices` 추가: 폐지 예정, 알파·베타·호환성 레벨 4, 같은 Kind의 다른 API 후보를 안내한다(`valid` 판정과 업그레이드 비교 응답은 그대로).

## 0.1.0

- 마켓플레이스 매니페스트, `ocp-api-book` 스킬, `api-book` MCP 서버 최초 배포.
