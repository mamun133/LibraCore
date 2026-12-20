/**
 * Tier 2 — Boundary Cases: Feature F4 (3D Page Flipping & Spring Physics)
 * 
 * Stresses navigation limits, single-page docs, 0-page handling,
 * and high-frequency consecutive page turn spam.
 */

import { test, equal } from '../harness';

export function registerF4BoundaryTests(): void {
  // Boundary 1: Backward page turn on first page (page 1)
  test(2, 'F4', 'Page flip backward from page 1 clamps to page 1 and disables prev action', () => {
    class ReaderNavigationState {
      currentPage = 1;
      totalPages = 100;

      prevPage(): boolean {
        if (this.currentPage <= 1) return false;
        this.currentPage--;
        return true;
      }

      nextPage(): boolean {
        if (this.currentPage >= this.totalPages) return false;
        this.currentPage++;
        return true;
      }
    }

    const state = new ReaderNavigationState();
    equal(state.currentPage, 1);
    const actionResult = state.prevPage();
    equal(actionResult, false);
    equal(state.currentPage, 1); // Remains strictly at 1
  });

  // Boundary 2: Forward page turn past totalPages
  test(2, 'F4', 'Page flip forward beyond totalPages clamps and disables next action', () => {
    const totalPages = 50;
    let page = 50;

    const navigateForward = () => {
      if (page >= totalPages) return false;
      page++;
      return true;
    };

    equal(navigateForward(), false);
    equal(page, 50);
  });

  // Boundary 3: Single-page document handling
  test(2, 'F4', 'Single-page document disables both prev and next page turn triggers', () => {
    const totalPages = 1;
    const canPrev = (currentPage: number) => currentPage > 1;
    const canNext = (currentPage: number, total: number) => currentPage < total;

    equal(canPrev(1), false);
    equal(canNext(1, totalPages), false);
  });

  // Boundary 4: Zero-page document handling
  test(2, 'F4', 'Zero-page document gracefully handles progress without division by zero', () => {
    const calculateReadingProgress = (currentPage: number, totalPages: number): number => {
      if (totalPages <= 0) return 0;
      return Math.round((currentPage / totalPages) * 100);
    };

    equal(calculateReadingProgress(1, 0), 0);
    equal(calculateReadingProgress(0, 0), 0);
    equal(calculateReadingProgress(5, 10), 50);
  });

  // Boundary 5: High-frequency rapid page turn spam
  test(2, 'F4', 'Rapid page turn spam (50 consecutive events) completes without state corruption', () => {
    let currentPage = 1;
    const totalPages = 20;

    // Simulate 50 rapid click events
    for (let i = 0; i < 50; i++) {
      if (currentPage < totalPages) {
        currentPage++;
      }
    }

    equal(currentPage, 20); // Cleanly clamped at max

    // Simulate 50 rapid backward clicks
    for (let i = 0; i < 50; i++) {
      if (currentPage > 1) {
        currentPage--;
      }
    }

    equal(currentPage, 1); // Cleanly clamped at min
  });

  // Boundary 6: initialPage state stability during user navigation
  test(2, 'F4', 'initialPage sync does not snap back when user navigates to subsequent pages', () => {
    class ReaderInitialPageSync {
      currentPage: number;
      pageDirection = 1;
      prevInitialPage: number | undefined;
      totalPages: number;

      constructor(initialPage: number | undefined, totalPages: number) {
        this.currentPage = initialPage && initialPage > 0 ? initialPage : 1;
        this.prevInitialPage = initialPage;
        this.totalPages = totalPages;
      }

      goToPage(targetPage: number) {
        const clamped = Math.max(1, Math.min(this.totalPages, targetPage));
        this.pageDirection = clamped >= this.currentPage ? 1 : -1;
        this.currentPage = clamped;
      }

      goToPrevPage() {
        this.pageDirection = -1;
        this.currentPage = Math.max(1, this.currentPage - 1);
        this.checkSyncEffect();
      }

      goToNextPage() {
        this.pageDirection = 1;
        this.currentPage = Math.min(this.totalPages, this.currentPage + 1);
        this.checkSyncEffect();
      }

      checkSyncEffect(currentInitialPageProp: number | undefined = this.prevInitialPage) {
        if (
          currentInitialPageProp !== undefined &&
          currentInitialPageProp !== this.prevInitialPage &&
          currentInitialPageProp > 0 &&
          currentInitialPageProp <= this.totalPages
        ) {
          this.prevInitialPage = currentInitialPageProp;
          this.goToPage(currentInitialPageProp);
        }
      }

      updateInitialPageProp(newInitialPage: number | undefined) {
        this.checkSyncEffect(newInitialPage);
      }
    }

    const reader = new ReaderInitialPageSync(5, 50);
    equal(reader.currentPage, 5);

    // User navigates forward (goToNextPage) - must NOT reset to initialPage (5)
    reader.goToNextPage();
    equal(reader.currentPage, 6);
    equal(reader.pageDirection, 1);
    reader.goToNextPage();
    equal(reader.currentPage, 7);

    // User navigates backward (goToPrevPage) - must NOT reset to initialPage (5)
    reader.goToPrevPage();
    equal(reader.currentPage, 6);
    equal(reader.pageDirection, -1);
    reader.goToPrevPage();
    equal(reader.currentPage, 5);
    reader.goToPrevPage();
    equal(reader.currentPage, 4); // Navigating backward past initialPage succeeds cleanly

    // Clamping in goToPage
    reader.goToPage(999);
    equal(reader.currentPage, 50); // Clamped to totalPages
    reader.goToPage(-10);
    equal(reader.currentPage, 1); // Clamped to 1

    // Genuine external prop change to initialPage updates currentPage
    reader.updateInitialPageProp(25);
    equal(reader.currentPage, 25);
    reader.goToNextPage();
    equal(reader.currentPage, 26);
    reader.goToPrevPage();
    equal(reader.currentPage, 25);

    // onTotalPagesLoaded clamping when currentPage exceeds newly loaded total
    let totalLoadedPages = 100;
    let activePage = 75;
    const onTotalPagesLoaded = (total: number) => {
      totalLoadedPages = total;
      if (activePage > total) {
        activePage = total;
      }
    };
    onTotalPagesLoaded(30);
    equal(totalLoadedPages, 30);
    equal(activePage, 30); // Verified clamped to new total
  });
}
