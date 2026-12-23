import Image from "next/image";
import Link from "next/link";
import Header from "@/components/layout/Header";
import ProductDemo from "@/features/product-demo/ProductDemo";
import styles from "./home.module.css";

const steps = [
  { title: "공고 검색", description: "나라장터 공고를 찾고 첨부된 제안요청서를 확인합니다." },
  { title: "자료 연결", description: "회사소개서와 수행 실적을 공고 요구사항에 연결합니다." },
  { title: "초안 작성", description: "사업 분야에 맞는 PPT 양식을 골라 제안서를 구성합니다." },
  { title: "미리보기·검수", description: "슬라이드를 수정하고 제출 전 확인할 항목을 검토합니다." },
];

const workspaces = [
  {
    title: "제안서 작업실",
    description: "공고 요구사항과 회사 증빙을 바탕으로 제안서 초안을 만들고, 미리보기에서 한 장씩 다듬으세요.",
    action: "제안서 작업실 열기",
    href: "/dashBoard/matchBid",
    image: "/product-demo/screens/edit.jpg",
    imageAlt: "슬라이드와 AI 수정 도구를 함께 보여주는 제안서 미리보기 예시",
  },
  {
    title: "발표자료 작업실",
    description: "작업하던 PPTX 또는 새 양식에서 시작하세요. 유지할 페이지를 고르고 참고자료를 더해 이어서 작성할 수 있습니다.",
    action: "발표자료 작업실 열기",
    href: "/dashBoard/presentations",
    image: "/product-demo/screens/studio.jpg",
    imageAlt: "슬라이드 목록과 편집 화면을 보여주는 발표자료 작업 예시",
  },
];

const questions = [
  ["OpenAI API 잔액이 없어도 사용할 수 있나요?", "로컬 AI 모드에서는 서버 노트북의 Gemma로 작성합니다. OpenAI 키나 잔액은 필요하지 않으며, 서버 노트북과 로컬 모델은 실행 중이어야 합니다."],
  ["만들던 PPTX를 이어서 작성할 수 있나요?", "발표자료 작업실에서 PPTX와 참고자료를 올리세요. 유지할 페이지를 정하고 AI에 추가하거나 수정할 부분을 요청할 수 있습니다."],
  ["파일을 올리면 노트북의 원본이 바뀌나요?", "업로드한 복사본으로 작업합니다. 노트북에 저장된 원본은 그대로 있고, 작업한 파일은 다시 다운로드할 수 있습니다."],
  ["AI가 만든 제안서를 바로 제출해도 되나요?", "제출 전에 공고의 최신 변경, 참가 자격, 회사 증빙, 지정 서식과 가격을 직접 확인하세요. 미리보기와 별도 검수 결과로 초안을 확인할 수 있습니다."],
];

export default function MainPage() {
  return (
    <main className={styles.home}>
      <Header />

      <section id="product-demo" aria-labelledby="home-title" className={styles.hero}>
        <div className={styles.heroCopy}>
          <h1 id="home-title" className={styles.heroTitle}>
            나라장터 제안서 자동 입찰 서비스
          </h1>
          <div className={styles.heroActions}>
            <Link href="/dashBoard/bidList" className={styles.primaryAction}>
              입찰공고 찾아보기 <span aria-hidden="true">→</span>
            </Link>
            <Link href="/dashBoard/presentations">
              발표자료 작성하기 <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>
        <ProductDemo />
      </section>

      <section id="how-it-works" aria-labelledby="workflow-title" className={styles.section}>
        <div className={styles.sectionHeading}>
          <h2 id="workflow-title">공고에서 제안서까지</h2>
          <Link className={styles.textLink} href="/dashBoard/templates">분야별 PPT 양식 보기 <span aria-hidden="true">↗</span></Link>
        </div>
        <ol className={styles.workflow}>
          {steps.map(({ title, description }, index) => (
            <li key={title}>
              <span className={styles.stepNumber} aria-hidden="true">{index + 1}</span>
              <h3>{title}</h3>
              <p>{description}</p>
            </li>
          ))}
        </ol>
      </section>

      <section id="workspaces" aria-labelledby="workspaces-title" className={styles.section}>
        <div className={styles.sectionHeading}>
          <h2 id="workspaces-title">두 가지 작업실</h2>
        </div>
        <div className={styles.workspaceGrid}>
          {workspaces.map(({ title, description, action, href, image, imageAlt }) => (
            <article key={href} className={styles.workspace}>
              <div className={styles.workspaceCopy}>
                <h3>{title}</h3>
                <p>{description}</p>
                <Link className={styles.textLink} href={href}>{action} <span aria-hidden="true">→</span></Link>
              </div>
              <div className={styles.workspaceVisual}>
                <div className={styles.workspaceImage}>
                  <Image
                    src={image}
                    alt={imageAlt}
                    fill
                    sizes="(max-width: 720px) 91vw, (max-width: 1160px) 44vw, 480px"
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section id="questions" aria-labelledby="questions-title" className={`${styles.section} ${styles.faq}`}>
        <h2 id="questions-title">자주 묻는 질문</h2>
        <div className={styles.questionList}>
          {questions.map(([question, answer]) => (
            <details key={question}>
              <summary>
                <span>{question}</span>
                <span aria-hidden="true" className={styles.questionIcon} />
              </summary>
              <p>{answer}</p>
            </details>
          ))}
        </div>
      </section>

      <footer className={styles.footer}>
        <div>
          <Link href="/mainPage" className={styles.footerBrand}>AI입찰비서</Link>
          <nav aria-label="하단 메뉴">
            <Link href="/dashBoard/myCompanyInfo">회사정보</Link>
            <Link href="/dashBoard/matchBid">제안서 작업실</Link>
            <Link href="/dashBoard/presentations">발표자료 작업실</Link>
          </nav>
        </div>
      </footer>
    </main>
  );
}
