#include "KathmanduMetaSoundDirector.h"

void UKathmanduMetaSoundDirector::SetActiveAudioZone(EKathmanduAudioZone Zone, bool bGangaAaratiActive)
{
    // MetaSounds graph parameter routing triggered per streaming zone
    (void)Zone;
    (void)bGangaAaratiActive;
}

float UKathmanduMetaSoundDirector::ComputeJetDopplerPitchScale(float RadialVelocityMetersPerSec) const
{
    constexpr float SpeedOfSound = 340.3f;
    const float ClampedV = FMath::Clamp(RadialVelocityMetersPerSec, -200.0f, 200.0f);
    return SpeedOfSound / (SpeedOfSound - ClampedV);
}
