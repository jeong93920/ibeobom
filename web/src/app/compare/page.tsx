import { CompareWorkspace } from '@/components/compare/CompareWorkspace';
import { PageHeader } from '@/components/ui/PageHeader';

export default function ComparePage() {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-10 pt-8 sm:px-8">
      <PageHeader
        label="Side by side"
        word="Compare"
        title="나란히 비교 & 코디 저장"
        description="같은 옷의 M/L 사이즈를 비교하거나, 서로 다른 코디 2~3개를 나란히 놓고 저장하세요."
      />
      <CompareWorkspace />
    </main>
  );
}
