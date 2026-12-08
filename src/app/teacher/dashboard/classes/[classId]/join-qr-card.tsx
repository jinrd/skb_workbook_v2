import { joinQrSvg, joinUrl } from "@/lib/join-qr";
import { FormCard } from "../class-form-fields";
import { CopyJoinUrl, RegenerateJoinQr } from "./join-qr-controls";

/**
 * 반 QR 카드. 강사가 수업 때 화면에 띄우거나 인쇄해 두면 학생이 휴대폰으로 찍어 입장합니다.
 * 관리자와 담당 강사가 보고, 새로 만들기는 관리자만 합니다. 보관된 반은 입장할 수 없어 QR을 보여 주지 않습니다.
 */
export async function JoinQrCard({
  classId,
  joinToken,
  archived,
  canRegenerate,
}: {
  classId: string;
  joinToken: string;
  archived: boolean;
  canRegenerate: boolean;
}) {
  const description = "학생이 휴대폰으로 찍어 이름과 PIN으로 입장합니다. 입장은 수업 시간에만 됩니다.";
  if (archived) {
    return (
      <FormCard id="join-qr" title="학생 입장 QR" description={description}>
        <p className="text-sm text-secondary-foreground">보관된 반은 학생이 입장할 수 없습니다.</p>
      </FormCard>
    );
  }

  const url = joinUrl(joinToken);
  const svg = await joinQrSvg(url);

  return (
    <FormCard id="join-qr" title="학생 입장 QR" description={description}>
      <div className="flex flex-col gap-4 md:flex-row md:items-start">
        {/* qrcode가 만든 SVG(우리 서버에서 만든 값)라 그대로 넣습니다. */}
        <div
          role="img"
          aria-label={`학생 입장 QR: ${url}`}
          className="size-48 shrink-0 self-center rounded-lg border [&>svg]:size-full md:self-start"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
        <div className="flex min-w-0 flex-col gap-3">
          <p className="text-sm break-all text-secondary-foreground">{url}</p>
          <div className="flex flex-wrap gap-2">
            <CopyJoinUrl url={url} />
            {canRegenerate && <RegenerateJoinQr key={joinToken} classId={classId} />}
          </div>
        </div>
      </div>
    </FormCard>
  );
}
