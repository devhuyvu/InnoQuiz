import campusSmall from "../../assets/images/hubt-campus-512.webp";
import campusMedium from "../../assets/images/hubt-campus-800.webp";
import campusLarge from "../../assets/images/hubt-campus-1200.webp";

interface HubtCampusPhotoProps {
  className?: string;
  sizes: string;
  priority?: boolean;
}

export default function HubtCampusPhoto({ className = "", sizes, priority = false }: HubtCampusPhotoProps) {
  return (
    <figure className={`relative isolate overflow-hidden bg-[#281a39] ${className}`}>
      <img
        src={campusMedium}
        srcSet={`${campusSmall} 512w, ${campusMedium} 800w, ${campusLarge} 1200w`}
        sizes={sizes}
        width={800}
        height={600}
        alt="Mặt tiền Trường Đại học Kinh doanh và Công nghệ Hà Nội với cửa kính vòm"
        fetchPriority={priority ? "high" : "auto"}
        loading={priority ? "eager" : "lazy"}
        decoding="async"
        className="absolute inset-0 size-full object-cover object-[center_42%]"
      />
      <figcaption className="absolute right-2 bottom-2 left-2 flex justify-end">
        <span className="rounded-lg bg-[#181327] px-2.5 py-1.5 text-[11px] leading-4 text-white">
          Ảnh{" "}
          <a className="underline underline-offset-2" href="https://commons.wikimedia.org/wiki/File:HUBT_2023.jpg">AxitTDTbenzoic</a>
          {" · "}
          <a className="underline underline-offset-2" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>
          {" · Đã cắt khung"}
        </span>
      </figcaption>
    </figure>
  );
}
