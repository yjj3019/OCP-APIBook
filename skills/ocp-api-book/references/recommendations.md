# 시나리오별 API 제안 플레이북

이 문서는 "무엇을 쓰면 좋은가"를 묻는 질문에서 후보를 좁히는 출발점이다. 아래 후보의 존재, 그룹·버전, 호환 등급(tier)은 카탈로그 5.0 조회로 확인한 값이다. 그러나 선택 이유와 트레이드오프는 일반 설계 지식이다. 답할 때는 반드시 해당 릴리스에서 `get_api`·`get_fields`·`get_constraints`로 다시 확인하고, 카탈로그로 확인한 사실과 설계 판단을 구분해 쓴다.

호환 등급(tier)은 `search_apis`·`get_api` 결과의 `tier`다. 1은 한 메이저 릴리스 안에서 안정, 4는 보장 없음에 해당한다. 값이 없으면 상위 프로젝트(Kubernetes 등) 정책을 따르는 API일 수 있으므로 등급이 없다고 불안정하다고 단정하지 않는다.

## 1. 외부 HTTP(S) 노출

| 후보 | 카탈로그 확인 | 이럴 때 |
|---|---|---|
| `route.openshift.io/v1 Route` | tier 1, 4.20–5.0 | OpenShift 전용 환경, 라우터의 re-encrypt·passthrough·edge 종단, 가중치 기반 A/B(`spec.alternateBackends`)가 필요할 때 |
| `networking.k8s.io/v1 Ingress` | 4.20–5.0 | 다른 Kubernetes와 매니페스트를 공유해야 할 때. 단순 호스트·경로 라우팅 |
| `gateway.networking.k8s.io/v1 Gateway`·`HTTPRoute` | 4.20–5.0 | 역할 분리(인프라팀이 Gateway, 앱팀이 HTTPRoute), 헤더·쿼리 매칭 등 풍부한 라우팅 |

확인할 것: Route는 `get_fields path=spec.tls`로 종단 방식별 필수 필드를, `get_constraints`로 상호 배타 규칙을 확인한다. 사용자의 클러스터에서 Gateway API 컨트롤러가 실제로 구성돼 있는지는 카탈로그로 알 수 없다. 클러스터 확인이 필요하다고 알린다.

## 2. 네트워크 격리·정책

| 후보 | 이럴 때 |
|---|---|
| `networking.k8s.io/v1 NetworkPolicy` | 네임스페이스 소유자가 자기 앱의 ingress/egress를 제한 |
| `policy.networking.k8s.io/v1alpha1 AdminNetworkPolicy` / `BaselineAdminNetworkPolicy` | 클러스터 관리자가 모든 네임스페이스에 강제 규칙·기본 규칙 적용. 알파 버전이므로 버전 안정성을 반드시 경고한다 |
| `k8s.ovn.org/v1 EgressFirewall` | 네임스페이스에서 외부 대상으로 나가는 트래픽 허용·차단 |
| `k8s.ovn.org/v1 EgressIP` | 외부 시스템 방화벽이 허용하는 고정 출발 IP가 필요할 때 |
| `k8s.ovn.org/v1 UserDefinedNetwork` / `ClusterUserDefinedNetwork` | 워크로드를 별도 네트워크 세그먼트로 분리 |
| `k8s.cni.cncf.io/v1 NetworkAttachmentDefinition`, `v1beta1 MultiNetworkPolicy` | 보조 네트워크 인터페이스와 그 정책 |

## 3. 워크로드 형태

| 요구 | 제안 |
|---|---|
| 무상태 서비스 | `apps/v1 Deployment` + `autoscaling/v2 HorizontalPodAutoscaler` + `policy/v1 PodDisruptionBudget` |
| 안정적 식별자·볼륨이 필요한 상태 저장 | `apps/v1 StatefulSet` |
| 노드마다 하나 | `apps/v1 DaemonSet` |
| 일회성·주기 실행 | `batch/v1 Job`, `CronJob` |
| 기존 `DeploymentConfig` 사용 중 | 카탈로그에 `apps.openshift.io DeploymentConfig`(tier 1)가 있고 설명에 폐기 표시는 없다. 신규 작성은 이식성 때문에 `Deployment`를 기본 제안하는 일반 설계 판단이며, 지원 종료 여부는 공식 문서로 확인해 인용한다 |

## 4. 멀티테넌시와 자원 통제

| 요구 | 제안 |
|---|---|
| 네임스페이스 하나의 총량 제한 | `core/v1 ResourceQuota` |
| 여러 네임스페이스(팀·라벨 단위)에 걸친 총량 | `quota.openshift.io/v1 ClusterResourceQuota`(tier 1) |
| 컨테이너 기본값·상한 | `core/v1 LimitRange` |
| 권한 있는 Pod·UID 제약 | `security.openshift.io/v1 SecurityContextConstraints`(tier 1). 기본은 제한적 SCC에 맞춘 매니페스트를 제안하고, 새 SCC 부여는 최후 수단으로 둔다 |

## 5. 이미지·레지스트리

| 요구 | 제안 |
|---|---|
| 미러 레지스트리·연결 끊긴 환경 | `config.openshift.io/v1 ImageDigestMirrorSet`, `ImageTagMirrorSet`(tier 1). 다이제스트 기반 미러가 기본이고 태그 기반은 별도 요구가 있을 때 |
| 기존 `ImageContentSourcePolicy` | 카탈로그상 tier 4(`operator.openshift.io/v1alpha1`, "호환성 미제공")이며 폐기 여부는 카탈로그에 기록돼 있지 않다. 신규에는 tier 1인 위 두 리소스를 제안하고, 기존 것의 이전 여부는 공식 문서 확인을 안내한다 |
| 이미지 변경 추적·트리거 | `image.openshift.io/v1 ImageStream`(tier 1) |

## 6. 노드·OS 설정

`machineconfiguration.openshift.io/v1`의 `MachineConfig`, `MachineConfigPool`, `KubeletConfig`(모두 tier 1). 선택 기준: kubelet 매개변수는 `KubeletConfig`를 먼저 검토하고, 파일·systemd 같은 OS 수준 변경만 `MachineConfig`를 쓴다. 적용 시 노드 롤링 재시작이 일어날 수 있음을 반드시 알린다(일반 지식, 공식 문서로 확인).

## 7. 모니터링·알림

| 요구 | 제안 |
|---|---|
| 앱 메트릭 수집 | `monitoring.coreos.com/v1 ServiceMonitor` 또는 `PodMonitor` |
| 앱 알림 규칙 | `PrometheusRule`. 플랫폼 기본 규칙의 튜닝은 `monitoring.openshift.io/v1 AlertingRule`(tier 1) 범위를 확인한다 |

## 8. 스토리지

`core/v1 PersistentVolumeClaim`, `storage.k8s.io/v1 StorageClass`, `snapshot.storage.k8s.io/v1 VolumeSnapshot`. 접근 모드·확장·스냅샷 지원은 CSI 드라이버에 달려 있어 카탈로그만으로 확정할 수 없다. 사용 중인 드라이버 확인을 요청한다.

## 9. 오퍼레이터 설치·관리

| 후보 | 비고 |
|---|---|
| `operators.coreos.com` `Subscription`, `OperatorGroup`, `ClusterServiceVersion` | 기존 OLM 방식 |
| `olm.operatorframework.io/v1 ClusterExtension`, `ClusterCatalog` | 새 방식. 사용할 카탈로그가 이 방식을 지원하는지 `get_api`·공식 문서로 확인한다 |

## 10. 인증·권한

| 요구 | 제안 |
|---|---|
| 클러스터 로그인(LDAP, OIDC 등) | `config.openshift.io/v1 OAuth`(tier 1)의 아이덴티티 공급자 설정 |
| 사용자 묶음에 권한 부여 | `user.openshift.io/v1 Group`(tier 1) + `RoleBinding` |
| 네임스페이스 권한 | `rbac.authorization.k8s.io/v1 Role` + `RoleBinding` |
| 여러 네임스페이스에서 재사용할 권한 | `ClusterRole` + 네임스페이스별 `RoleBinding`. 클러스터 전체 부여는 `ClusterRoleBinding`을 쓰되 범위가 넓음을 알린다 |
| 워크로드 신원 | `core/v1 ServiceAccount`. 사용자 객체(`User`)는 직접 만들기보다 아이덴티티 공급자 연동이 일반적이다(설계 판단) |

## 11. 클러스터 전역 설정(프록시·인증서·Ingress)

| 요구 | 제안 |
|---|---|
| 클러스터 전역 프록시와 신뢰 CA | `config.openshift.io/v1 Proxy`(tier 1). CA 번들은 `ConfigMap`으로 참조한다 |
| API 서버 사용자 지정 인증서 | `config.openshift.io/v1 APIServer`(tier 1), 인증서는 `Secret` |
| 기본 라우터 인증서·샤딩 | `operator.openshift.io/v1 IngressController`(tier 1) |

실제 인증서·키 값은 매니페스트에 넣지 않고 예시 값으로 대체한다. 적용 중 서비스 중단 가능성은 공식 문서로 확인한다(일반 지식).

## 12. 업그레이드·상태 점검

`config.openshift.io/v1 ClusterVersion`, `ClusterOperator`(tier 1)가 업데이트와 오퍼레이터 상태의 기준이다. API 변화는 `compare_versions`(`from`·`to`)로, 기존 YAML의 영향은 `validate_manifest`(`from`·`to`)로 확인한다. 폐지 예정·알파/베타는 `validate_manifest` 응답의 `notices`가 알려 준다. 클러스터의 실제 상태는 카탈로그로 알 수 없으므로 `oc get clusterversion` 같은 확인을 안내한다.

## 제안 답변 형식

1. 결론: 추천 API와 이유 한두 문장
2. 대안과 선택 기준 (표)
3. 최소 매니페스트 (`generate_manifest` → `validate_manifest` 통과분)
4. 릴리스 주의사항 (`compare_versions`, `get_constraints`)
5. 근거 구분: "카탈로그로 확인" / "일반 설계 판단" / "클러스터에서 확인 필요"
