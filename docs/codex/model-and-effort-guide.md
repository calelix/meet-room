# Codex 모델과 Effort 선택 가이드

## 현재 선택 가능한 모델과 Effort

2026-12-05에 Codex CLI 0.174.0에서 ChatGPT로 로그인해 확인했다. 모델과 Effort는 계정과 워크스페이스에 따라 달라질 수 있다. [Codex App Server 모델 목록](https://learn.chatgpt.com/docs/app-server#list-models-modellist)

### 모델

`codex app-server --stdio`의 `model/list`가 선택기에 표시하는 모델과 각 모델의 기본 Effort를 확인했다. 이 환경에서 카탈로그의 기본 모델은 GPT-6.2 Sol이다.

| 모델          | 모델 ID         | 기본 Effort | 최고 Effort |
| ------------- | --------------- | ----------- | ----------- |
| GPT-6.2 Sol   | `gpt-6.2-sol`   | `low`       | `ultra`     |
| GPT-6.2 Astra | `gpt-6.2-astra` | `low`       | `ultra`     |
| GPT-6.1 Terra | `gpt-6.1-terra` | `low`       | `ultra`     |
| GPT-6.1 Sol   | `gpt-6.1-sol`   | `low`       | `ultra`     |
| GPT-6 Astra   | `gpt-6-astra`   | `medium`    | `ultra`     |
| GPT-6 Sol     | `gpt-6-sol`     | `medium`    | `ultra`     |
| GPT-6 Luna    | `gpt-6-luna`    | `medium`    | `max`       |
| GPT-5.6 Luna  | `gpt-5.6-luna`  | `medium`    | `max`       |

OpenAI는 2026-12-02에 대부분 계정의 모델 선택기에서 GPT-5.6 Sol과 GPT-5.6 Terra를 숨겼다. 확인 환경에서도 두 모델은 `model/list`에 `includeHidden: true`를 지정했을 때 숨김 항목으로 반환됐다. [Codex 모델 안내](https://learn.chatgpt.com/docs/models)

### Effort

Effort는 요청을 처리할 때 모델이 들이는 추론의 정도를 정한다. 표의 모든 모델은 `low`, `medium`, `high`, `xhigh`, `max`를 지원한다.


| Effort   | 의미                                              |
| -------- | ----------------------------------------------- |
| low    | 범위가 분명한 작업에 쓰는 가벼운 추론. 앱에서는 Light로 표시된다.        |
| medium | 응답 속도와 추론 깊이의 균형을 맞춘다.                          |
| high   | 여러 단계나 조건을 검토할 때 추론을 늘린다.                       |
| xhigh  | 복잡한 분석이나 판단에 더 깊은 추론을 쓴다.                       |
| max    | 한 작업에 더 많은 추론 시간을 들인다.                          |
| ultra  | 최대 추론을 사용하며, Codex가 필요에 따라 서브에이전트에 작업을 자동 위임한다. |

이 저장소에서는 사용자가 서브에이전트 위임을 지시한 경우에만 `ultra`를 선택한다. [Codex의 서브에이전트 사용 방식](https://learn.chatgpt.com/guides/prompting-gpt-6-2-astra#use-subagents-for-parallel-work)

## 업무별 모델과 Effort

사용자가 서브에이전트 위임을 지시하지 않은 Codex 작업에 적용한다. 이 저장소에서 일반 개발에 권장하는 설정은 GPT-6.1 Terra `medium`이다.


| 등급       | 적용 업무                                                     | Model         | Effort   |
| -------- | --------------------------------------------------------- | ------------- | -------- |
| T0 경량    | 로그 분류, 요약, 포맷 변환, 번역 초안, 코드 탐색 보조                         | GPT-6 Luna    | 별도 지정 없음 |
| T1 표준    | 작은 기능, 단순 버그 수정, 테스트, 일반 코드 리뷰, 문서 작성                     | GPT-6.1 Terra | medium |
| T2 설계·분석 | 여러 파일에 걸친 설계, 원인 불명 버그, 보안·결제·DB 변경 검토, 장애 분석, 릴리즈 리뷰     | GPT-6.2 Sol   | xhigh  |
| T3 난제    | Sol로 두 차례 시도해도 해결되지 않는 문제. 사용 여부는 본인 재량이며 분석만 요청하기를 권장한다. | GPT-6.2 Astra | 별도 지정 없음 |


## 분석과 구현 전환

1. Terra에서 같은 실패가 두 번 발생하거나 원인이 여러 계층에 걸치면 GPT-6.2 Sol xhigh로 전환해 분석만 요청한다.
2. xhigh와 max는 분석·계획·리뷰 중 한 가지에 범위를 좁혀 한 번 사용한다.
3. 분석이나 계획을 마치면 구현을 별도 요청으로 진행한다. 일반 구현은 GPT-6.1 Terra medium, 여러 파일에 걸친 복잡한 구현은 GPT-6.2 Sol medium을 사용한다.

## 비용과 모델 확인

같은 결과를 얻을 수 있다면 비용이 낮은 모델을 선택한다. Effort를 올리면 응답 시간과 추론 토큰 사용량이 늘어날 수 있으므로 재작업 비용이 큰 단계에 쓴다.

CLI에서 `/model`을 실행해 현재 선택 가능한 모델과 Effort를 확인한다. 모델을 고른 뒤 **More reasoning…**을 선택하면 해당 모델에서 지원하는 `max`와 `ultra`를 확인할 수 있다. [Codex 모델과 Effort 선택](https://learn.chatgpt.com/docs/models)
