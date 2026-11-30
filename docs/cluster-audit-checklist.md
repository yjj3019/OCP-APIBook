# OpenShift 클러스터 API 점검 체크리스트와 보고서 틀

> 이 문서는 환경과 무관한 일반 가이드입니다. 접속 방법, 계정, 승인 절차, 수집 범위는 환경마다 다르므로 각 환경 담당자가 정합니다. 접속 정보와 수집 결과는 이 문서나 저장소에 기록하지 않습니다.

## 1. 목적과 범위

- 목적: 클러스터에 실제로 쓰이는 API와 매니페스트를 API Book 카탈로그와 대조해 문제와 개선 가능성을 찾는다.
- 범위: API 리소스의 스키마, 버전, 폐지, 제약. 성능·비용·용량 판단은 범위 밖이다.
- 산출물: 4장의 보고서.

## 2. 원칙

1. **읽기 전용**: `get`, `list`만 사용한다. `apply`, `patch`, `delete`는 제안만 하고 실행은 별도 승인 후에 한다.
2. **Secret 제외**: Secret은 수집하지 않는다. 보고서에 토큰, 인증서, 키, 호스트명, IP를 넣지 않는다.
3. **근거 등급 표기**: 모든 발견 항목에 아래 등급을 붙인다.

| 등급 | 의미 | 출처 |
|---|---|---|
| A. 카탈로그 확인 | 도구 응답으로 확인된 사실 | `get_api`, `get_fields`, `get_constraints`, `compare_versions`, `validate_manifest` |
| B. 설계 판단 | 일반 관행과 트레이드오프 | `suggest_apis`의 `when`, 모델의 판단 |
| C. 클러스터 확인 필요 | 설치 상태나 정책에 따라 달라짐 | 컨트롤러, CSI 드라이버, 어드미션 정책 |

4. **단정 금지**: 수집하지 않은 항목은 "점검하지 않음"으로 쓴다. 카탈로그에 없는 API는 추천하지 않는다.

## 3. 점검 절차와 체크리스트

### 3.1 사전 확인

| # | 항목 | 방법 | 비고 |
|---|---|---|---|
| P1 | 클러스터 릴리스 확인 | `oc get clusterversion version -o jsonpath='{.status.desired.version}'` | 이후 모든 조회의 `version` 인자로 사용 |
| P2 | 카탈로그 기준 일치 | `get_catalog_status` | 대상 릴리스의 revision과 날짜를 보고서에 기록 |
| P3 | 점검 목표 릴리스 | 업그레이드 대상 버전을 담당자에게 확인 | 없으면 현재 버전만 점검 |
| P4 | 수집 범위와 제외 대상 합의 | 네임스페이스, 리소스 종류, Secret 제외 | 환경별 승인 절차를 따름 |

### 3.2 API 버전·폐지

| # | 항목 | 수집 | 카탈로그 대조 | 등급 |
|---|---|---|---|---|
| A1 | 제거 예정 API 사용 | `oc get apirequestcounts`에서 `status.removedInRelease`가 있는 항목 | `get_api`로 대상 릴리스 제공 여부 확인 | A |
| A2 | 카탈로그에 없는 apiVersion | 사용 중인 `apiVersion`/`kind` 목록 | `validate_manifest`의 `api-mismatch` | A |
| A3 | 폐지 예정 제약이 걸린 필드 | 사용 중인 리소스 | `get_constraints` (type=`dep`) | A |
| A4 | 알파·베타 API 사용 | apiVersion에 `alpha`·`beta` 포함 | `validate_manifest`의 notices, `get_api`의 tier | A |
| A5 | DeploymentConfig 등 구형 리소스 | `oc get dc -A` 등 | `suggest_apis`(workload) 대체 후보 | A + B |

### 3.3 스키마·매니페스트

| # | 항목 | 수집 | 카탈로그 대조 | 등급 |
|---|---|---|---|---|
| S1 | 필수 필드 누락 | `oc get <kind> -o yaml` 정규화본 | `validate_manifest` (`required`) | A |
| S2 | 조건부·상호 배타 필드 | 해당 리소스 | `get_constraints` (type=`cond`, `excl`) | A |
| S3 | 불변 필드 변경 계획 | 변경 예정 매니페스트 | `get_constraints` (type=`imm`) | A |
| S4 | 값 제한 위반 | 해당 리소스 | `get_constraints` (type=`limit`) | A |
| S5 | 업그레이드 시 필드·타입·필수 변경 | 사용 중인 리소스 종류 | `compare_versions` (현재 → 목표) | A |

정규화: `status`, `metadata.managedFields`, `metadata.resourceVersion`, `metadata.uid`, 서버가 채운 기본값을 제거한 뒤 `validate_manifest`에 전달한다. 정규화하지 않으면 잡음이 생긴다.

### 3.4 설계 개선 (카탈로그 외 판단 포함)

| # | 항목 | 대조 | 등급 |
|---|---|---|---|
| D1 | 외부 노출 방식 적합성(Route/Ingress/Gateway API) | `suggest_apis`(expose) | A(존재) + B(선택) |
| D2 | 워크로드 형태 적합성 | `suggest_apis`(workload) | A + B |
| D3 | 네트워크 격리 정책 유무 | `suggest_apis`(network-policy) | A + B + C |
| D4 | 가용성 설정(PDB, 복제본) | `suggest_apis`(workload) | B + C |
| D5 | 리소스 요청·제한, 보안 컨텍스트 등 모범 사례 | 카탈로그에 규칙 없음 | B (별도 규칙 필요) |

D5처럼 규칙 근거가 카탈로그에 없는 항목은 B 등급으로만 보고하고, 확정 문제로 쓰지 않는다.

## 4. 보고서 틀

```markdown
# OpenShift API 점검 보고서

## 0. 개요
- 점검 일시:
- 점검 대상(환경 식별 약칭만 기재, 호스트·IP 금지):
- 현재 릴리스 / 목표 릴리스:
- 카탈로그 기준: (get_catalog_status의 revision, 날짜)
- 수집 범위와 제외 대상:
- 점검하지 않은 항목:

## 1. 요약
- 심각도별 건수: 높음 N / 중간 N / 낮음 N
- 업그레이드 차단 항목: (있으면 ID 나열)
- 핵심 권고 3줄 이내

## 2. 발견 항목
### [ID] 제목
- 심각도: 높음 | 중간 | 낮음
- 근거 등급: A | B | C
- 대상 리소스: kind, apiVersion, 네임스페이스/이름
- 현상:
- 근거: (도구 이름, 응답 요지, docUrl)
- 영향:
- 권고: (제안만. 변경은 별도 승인 후 수행)
- 대체 API / 수정 예시: (generate_manifest 후 validate_manifest 통과본)
- 확인 필요 사항: (등급 C 내용)

## 3. 업그레이드 영향 (현재 → 목표)
| 리소스 | 변경 유형 | 상세 | 근거(compare_versions) |
|---|---|---|---|

## 4. 개선 제안 (설계 판단)
| 영역 | 제안 | 근거 등급 | 전제 조건 |
|---|---|---|---|

## 5. 한계
- 카탈로그는 스키마 문서이며 실제 동작·성능을 보장하지 않는다.
- 점검하지 않은 영역과 수집하지 못한 이유.
```

### 심각도 기준(예시)

| 심각도 | 기준 |
|---|---|
| 높음 | 목표 릴리스에서 제거되는 API 사용, 필수 필드 누락으로 적용 불가 |
| 중간 | 폐지 예정 필드 사용, 알파·베타 API 의존 |
| 낮음 | 설계 개선 제안, 문서 확인 권장 |

## 5. 환경별로 정해야 할 것

- 접속 경로와 인증 방식, 사용 계정의 권한 범위
- 수집 승인 절차와 수집 결과 보관·폐기 규칙
- 보고서 배포 대상과 민감정보 마스킹 규칙
- D5 같은 모범 사례 점검 규칙의 기준(조직 표준)
