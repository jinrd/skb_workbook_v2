"use client";

import { createContext, useContext, useRef, useState, type KeyboardEvent, type ReactNode } from "react";

type TabId = "submit" | "history";

const TabsContext = createContext<{ showHistory: () => void } | null>(null);

/** 제출 폼 안에서 [제출 내역 보기]를 눌렀을 때 탭을 옮깁니다. 탭 밖에서 쓰면 null입니다. */
export function useStudentTabs() {
  return useContext(TabsContext);
}

/**
 * 학생 화면의 "제출하기" / "제출 내역" 탭(2026-12-08).
 * 두 패널을 모두 그려 두고 안 보이는 쪽을 hidden으로 감춥니다. 사진을 고르고 메모를 쓰다가 내역을 봐도
 * 폼의 입력과 줄여 둔 사진이 사라지지 않게 하려는 것입니다. 모양은 반 화면 탭(밑줄)과 같습니다.
 */
export function StudentTabs({
  historyCount,
  submitPanel,
  historyPanel,
}: {
  historyCount: number;
  submitPanel: ReactNode;
  historyPanel: ReactNode;
}) {
  const [current, setCurrent] = useState<TabId>("submit");
  const refs = useRef<Record<TabId, HTMLButtonElement | null>>({ submit: null, history: null });

  const tabs: { id: TabId; label: string }[] = [
    { id: "submit", label: "제출하기" },
    { id: "history", label: historyCount > 0 ? `제출 내역 ${historyCount}` : "제출 내역" },
  ];

  function select(id: TabId, focus = false) {
    setCurrent(id);
    if (focus) refs.current[id]?.focus();
  }

  // 방향키로 탭을 옮깁니다(두 개뿐이라 왼쪽·오른쪽·처음·끝 모두 반대편으로).
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) {
      event.preventDefault();
      const next: TabId =
        event.key === "Home" ? "submit" : event.key === "End" ? "history" : current === "submit" ? "history" : "submit";
      select(next, true);
    }
  }

  return (
    <TabsContext value={{ showHistory: () => select("history") }}>
      <div className="flex flex-col gap-6">
        <div role="tablist" aria-label="내 수업" onKeyDown={onKeyDown} className="flex gap-1 border-b">
          {tabs.map((tab) => {
            const selected = current === tab.id;
            return (
              <button
                key={tab.id}
                ref={(el) => {
                  refs.current[tab.id] = el;
                }}
                type="button"
                role="tab"
                id={`student-tab-${tab.id}`}
                aria-selected={selected}
                aria-controls={`student-panel-${tab.id}`}
                tabIndex={selected ? 0 : -1}
                onClick={() => select(tab.id)}
                className={`-mb-px inline-flex min-h-11 flex-1 items-center justify-center border-b-2 px-3 text-sm font-medium transition-colors ${
                  selected
                    ? "border-primary text-primary"
                    : "border-transparent text-secondary-foreground hover:text-foreground"
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        <div
          role="tabpanel"
          id="student-panel-submit"
          aria-labelledby="student-tab-submit"
          hidden={current !== "submit"}
          className="flex flex-col gap-4"
        >
          {submitPanel}
        </div>
        <div
          role="tabpanel"
          id="student-panel-history"
          aria-labelledby="student-tab-history"
          hidden={current !== "history"}
          className="flex flex-col gap-3"
        >
          {historyPanel}
        </div>
      </div>
    </TabsContext>
  );
}
