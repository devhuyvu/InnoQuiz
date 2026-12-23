import { GraduationCap, LibraryBig } from "lucide-react";
import { SearchableSelect } from "../../../components/ui/searchable-select";
import type { Category } from "../../../types/quiz.types";
import type { Major } from "../../../types/academic.interface";

interface Props {
  categories: Category[];
  majors: Major[];
  category: string;
  major: string;
  onCategory: (value: string) => void;
  onMajor: (value: string) => void;
  loading: boolean;
}

export function QuizFilter({ categories, majors, category, major, onCategory, onMajor, loading }: Props) {
  return <>
    <SearchableSelect
      value={category} onChange={onCategory} disabled={loading}
      placeholder="Tất cả môn học" searchPlaceholder="Tìm môn học…"
      options={categories.map(item => ({ value: item.id, label: item.name }))}
      icon={<LibraryBig size={17} />} containerClassName="min-w-0"
    />
    <SearchableSelect
      value={major} onChange={onMajor} disabled={loading}
      placeholder="Tất cả ngành" searchPlaceholder="Tìm tên, mã ngành…"
      options={majors.map(item => ({ value: item.id, label: item.name, subLabel: item.code }))}
      icon={<GraduationCap size={18} />} containerClassName="min-w-0"
    />
  </>;
}
