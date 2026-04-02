import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

/**
 * Get vaccines that were scheduled in the past for this child.
 * These are presented as a questionnaire to the parent.
 */
export async function getQuestionnaireForChild(child) {
  const now = new Date();

  const overdueVaccines = await prisma.vaccinationLog.findMany({
    where: {
      childId: child.id,
      scheduledDate: { lt: now },
      status: { in: ['PENDING', 'OVERDUE'] },
    },
    include: { vaccineSchedule: true },
    orderBy: { scheduledDate: 'asc' },
  });

  return overdueVaccines.map((log) => ({
    logId: log.id,
    vaccineScheduleId: log.vaccineScheduleId,
    vaccineName: log.vaccineSchedule.name,
    shortName: log.vaccineSchedule.shortName,
    ageLabel: log.vaccineSchedule.ageLabel,
    scheduledDate: log.scheduledDate,
    diseases: log.vaccineSchedule.diseases,
    question: `Was ${log.vaccineSchedule.name} (${log.vaccineSchedule.shortName}) given to your child? It was due at ${log.vaccineSchedule.ageLabel}.`,
  }));
}

/**
 * Process parent's questionnaire responses.
 * - If wasGiven: mark as DONE with provided date
 * - If not given: keep as OVERDUE
 */
export async function submitQuestionnaireResponse(childId, responses) {
  let marked = 0;
  let updated = 0;

  for (const response of responses) {
    const { vaccineScheduleId, wasGiven, givenDate, notes } = response;

    // Save questionnaire response record
    await prisma.questionnaireResponse.upsert({
      where: {
        id: `${childId}-${vaccineScheduleId}`,
      },
      create: {
        id: `${childId}-${vaccineScheduleId}`,
        childId,
        vaccineScheduleId,
        wasGiven,
        givenDate: givenDate ? new Date(givenDate) : null,
        notes,
      },
      update: {
        wasGiven,
        givenDate: givenDate ? new Date(givenDate) : null,
        notes,
        respondedAt: new Date(),
      },
    });

    if (wasGiven) {
      // Mark vaccination log as DONE
      await prisma.vaccinationLog.updateMany({
        where: { childId, vaccineScheduleId },
        data: {
          status: 'DONE',
          administeredDate: givenDate ? new Date(givenDate) : null,
          notes: notes || 'Marked via questionnaire',
        },
      });
      marked++;
    } else {
      // Ensure it remains OVERDUE
      await prisma.vaccinationLog.updateMany({
        where: { childId, vaccineScheduleId },
        data: { status: 'OVERDUE' },
      });
    }
    updated++;
  }

  return { updated, marked };
}
