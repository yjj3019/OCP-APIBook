# Changelog

플러그인(`.claude-plugin/plugin.json`)의 버전 기준이다. 스킬·MCP 서버·수록 데이터가 바뀌면 버전을 올리고 이 파일에 항목을 추가한다(`tools/test-playbook.js`가 확인한다).

## 0.2.0 - 2026-11-30

- 스킬에 제안 모드 추가: "어떤 API를 쓰는 게 좋은지" 같은 선택 질문에 후보 확인, 제약·릴리스 비교, 검증된 매니페스트까지 안내한다.
- `references/recommendations.md` 시나리오 플레이북(노출, 네트워크 정책, 워크로드, 쿼터·SCC, 이미지 미러, 노드 설정, 모니터링, 스토리지, OLM)과 기계가 읽는 `recommendations.json` 추가.
- 플레이북 후보를 4개 릴리스 카탈로그와 대조하는 `tools/test-playbook.js` 추가(PR·주간 갱신 CI에서 실행).
- `validate_manifest` 응답에 `notices` 추가: 폐지 예정, 알파·베타·호환성 레벨 4, 같은 Kind의 다른 API 후보를 안내한다(`valid` 판정과 업그레이드 비교 응답은 그대로).
- MCP 도구 `suggest_apis` 추가: 시나리오·키워드로 플레이북 후보를 찾고 릴리스별 제공 여부·`apiVersion`·호환성 레벨·폐지 제약 수를 카탈로그로 확인한다. 선택 기준은 `evidence` 필드로 설계 판단과 구분한다.
- 플레이북 시나리오 3개 추가(인증·권한, 클러스터 전역 설정, 업그레이드·상태 점검)와 `recommendations.json` 시나리오 구조화.
- `validate_manifest`의 폐지 안내를 필드 단위까지 검증하고 `Deprecated` 문장만 남기도록 정리.
- `skills/ocp-api-book/evals/evals.json` 평가 케이스(발동 10건, 비발동 3건)와 정적 검사 추가.
- `tools/install-api-skill.js`가 플러그인 중복 설치를 감지해 경고한다.
- 웹 홈에 "시나리오별 후보 API" 패널 추가(한·영). `tools/sync-playbook-web.js`가 플레이북 JSON과 동기화하고 `tools/test-scenarios.py`가 브라우저에서 검사한다.
- 첫 화면 압축 전송량 예산 테스트 `tools/test-budget.js` 추가(gzip 450KB, brotli 350KB).

## 0.1.0

- 마켓플레이스 매니페스트, `ocp-api-book` 스킬, `api-book` MCP 서버 최초 배포.
