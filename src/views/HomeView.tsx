import React from 'react';
import { useAtelier } from '../context/AtelierContext';
import { AtelierImage } from '../components/AtelierImage';
import { ShowroomCarousel3D } from '../components/three/ShowroomCarousel3D';
import type { Category } from '../types/atelier';

const DEPARTMENTS: {
  category: Category;
  title: string;
  subtitle: string;
  icon: string;
}[] = [
  {
    category: 'Apparel',
    title: 'Apparel & Outfits',
    subtitle: "Men's, Women's & Unisex Wear",
    icon: 'checkroom',
  },
  {
    category: 'Shoes',
    title: 'Shoes',
    subtitle: 'Sneakers, Loafers & Heels',
    icon: 'footprint',
  },
  {
    category: 'Watches',
    title: 'Watches',
    subtitle: 'Automatic & Dress',
    icon: 'watch',
  },
  {
    category: 'Bags',
    title: 'Bags & Carry',
    subtitle: 'Totes, Crossbodies & Clutches',
    icon: 'shopping_bag',
  },
];

export const HomeView: React.FC = () => {
  const { products, openCatalogueWithDept } = useAtelier();

  const findDepartmentImage = (cat: Category): string => {
    const match = products.find((p) =>
      cat === 'Apparel'
        ? p.category === 'Apparel' || p.category === 'Dresses'
        : p.category === cat
    );
    return match?.image || '';
  };

  return (
    <>
      {/* 1. SIGNATURE FEATURE: 3D Rotating Fashion Showroom */}
      <ShowroomCarousel3D />

      {/* 3. House Departments (Portals into the Boutique) */}
      <section className="bg-transparent border-b border-outline-variant py-gutter-xl sm:py-section-md">
        <div className="max-w-[1440px] mx-auto px-gutter-md lg:px-page-margin">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between mb-gutter-lg sm:mb-gutter-xl gap-gutter-sm sm:gap-gutter-md">
            <div>
              <span className="font-label text-label-md uppercase text-secondary tracking-widest">
                The Departments
              </span>
              <h2 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface mt-gutter-xs">
                Rooms of the House
              </h2>
            </div>
            <button
              type="button"
              onClick={() => openCatalogueWithDept('All')}
              className="font-label text-label-lg uppercase text-primary border-b border-primary pb-0.5 hover:text-on-primary-container whitespace-nowrap self-start sm:self-auto shrink-0"
            >
              Open Full Shop
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md lg:gap-gutter-lg items-stretch">
            {DEPARTMENTS.map((dept) => {
              const deptImage = findDepartmentImage(dept.category);
              const count = products.filter((p) =>
                dept.category === 'Apparel'
                  ? p.category === 'Apparel' || p.category === 'Dresses'
                  : p.category === dept.category
              ).length;

              return (
                <button
                  key={dept.category}
                  type="button"
                  onClick={() => openCatalogueWithDept(dept.category)}
                  className="group text-left flex flex-col justify-between bg-surface-container-low border border-outline-variant hover:border-primary transition-colors"
                >
                  <div className="aspect-[3/4] w-full overflow-hidden bg-surface-container flex items-center justify-center">
                    {deptImage ? (
                      <AtelierImage
                        src={deptImage}
                        alt={`${dept.title} collection`}
                        className="w-full h-full object-cover transition-transform duration-garment-hover ease-garment-hover group-hover:scale-105"
                      />
                    ) : (
                      <div className="flex flex-col items-center justify-center gap-gutter-sm p-gutter-md text-center">
                        <span
                          className="material-symbols-outlined text-display-md-mobile text-primary/70 group-hover:text-primary transition-colors"
                          aria-hidden="true"
                        >
                          {dept.icon}
                        </span>
                        <span className="font-mono text-mono-sm text-on-surface-variant uppercase">
                          {count === 0 ? 'Ready for Drops' : `${count} Pieces`}
                        </span>
                      </div>
                    )}
                  </div>
                  <div className="p-gutter-sm sm:p-gutter-md flex items-center justify-between gap-gutter-xs sm:gap-gutter-sm">
                    <div className="min-w-0">
                      <h3 className="font-headline text-title-md sm:text-headline-sm text-on-surface group-hover:text-primary transition-colors truncate">
                        {dept.title}
                      </h3>
                      <p className="font-body text-body-sm text-on-surface-variant truncate">
                        {dept.subtitle}
                      </p>
                    </div>
                    <span
                      className="material-symbols-outlined text-title-md text-on-surface-variant group-hover:text-primary transition-colors shrink-0"
                      aria-hidden="true"
                    >
                      arrow_forward
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
};
