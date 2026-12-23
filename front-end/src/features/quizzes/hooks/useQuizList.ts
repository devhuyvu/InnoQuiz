import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { useSelector } from "react-redux";
import type { RootState } from "../../../store";
import { quizApi } from "../../../services/api/Quiz.api";
import { majorApi } from "../../../services/api/Major.api";
import type { Major } from "../../../types/academic.interface";
import { categoryApi } from "../../../services/api/Category.api";
import type { QuizListResponse, Category } from "../../../types/quiz.types";
import { useDebounce } from "../../../hooks/useDebounce";
import { readQuizFilters, readPageSize } from "../quizDiscovery";

export function useQuizFilterOptions() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [majors, setMajors] = useState<Major[]>([]);
  const [filterVersion, setFilterVersion] = useState(0);
  const [filtersLoading, setFiltersLoading] = useState(true);
  const [filtersError, setFiltersError] = useState(false);
  useEffect(() => {
    let active = true;
    Promise.allSettled([categoryApi.getCategories(), majorApi.getPublicMajors()]).then(([subjects, departments]) => {
      if (!active) return;
      if (subjects.status === "fulfilled") setCategories(subjects.value);
      if (departments.status === "fulfilled") setMajors(departments.value);
      setFiltersError(subjects.status === "rejected" || departments.status === "rejected");
      setFiltersLoading(false);
    });
    return () => { active = false; };
  }, [filterVersion]);

  return {
    categories, majors, filtersLoading, filtersError,
    retryFilters: () => { setFiltersLoading(true); setFilterVersion(value => value + 1); },
  };
}

export const useQuizList = () => {
  const [params, setParams] = useSearchParams();
  const { search, categoryId: selectedCategory, majorId: selectedMajor, page } = readQuizFilters(params);
  const user = useSelector((state: RootState) => state.auth.user);
  const debouncedSearch = useDebounce(search, 300);
  const limit = readPageSize(params);
  const [revision, setRevision] = useState(0);
  const filters = useQuizFilterOptions();
  const [resource, setResource] = useState<{ key: string; data: QuizListResponse | null; error: string | null } | null>(null);
  const key = JSON.stringify([page, limit, debouncedSearch, selectedCategory, selectedMajor, user?.id, revision]);
  useEffect(() => {
    let active = true;
    quizApi.getQuizzes({ page, limit, search: debouncedSearch.trim() || undefined,
      categoryId: selectedCategory || undefined, majorId: selectedMajor || undefined,
    }).then(data => { if (active) setResource({ key, data, error: null }); })
      .catch(() => { if (active) setResource({ key, data: null, error: "Không thể tải danh sách bài thi." }); });
    return () => { active = false; };
  }, [key, page, limit, debouncedSearch, selectedCategory, selectedMajor]);
  const current = resource?.key === key ? resource : null;
  const loading = !current || search !== debouncedSearch;
  const totalPages = current?.data?.totalPages || 1;
  function updateFilters(values: Record<string, string>, replace = false) {
    setParams(previous => {
      const next = new URLSearchParams(previous);
      for (const [name, value] of Object.entries(values)) {
        if (value) next.set(name, value); else next.delete(name);
      }
      return next;
    }, { replace });
  }
  function handlePageChange(newPage: number) {
    if (newPage >= 1 && newPage <= totalPages && newPage !== page) {
      updateFilters({ page: String(newPage) });
      window.scrollTo({ top: 0, behavior: "auto" });
    }
  }
  return {
    ...filters,
    quizzes: current?.data?.items || [], total: current?.data?.total || 0,
    page, limit, totalPages, search, selectedCategory, selectedMajor,
    loading, error: current?.error || null,
    handleSearchChange: (value: string) => updateFilters({ search: value, page: "" }, true),
    handleSelectCategory: (value: string) => updateFilters({ categoryId: value, page: "" }),
    handleSelectMajor: (value: string) => updateFilters({ majorId: value, page: "" }),
    handlePageSizeChange: (value: number) => updateFilters({ limit: String(value), page: "" }),
    handlePageChange,
    handleResetFilter: () => updateFilters({ search: "", categoryId: "", majorId: "", page: "" }),
    refetchQuizzes: () => setRevision(value => value + 1),
  };
};
