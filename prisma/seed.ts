import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const existingUsers = await prisma.user.count();
  if (existingUsers > 0) {
    console.log("Seed skipped: users already exist.");
    return;
  }

  const projectNames = [
    "EuroLeague Türkiye",
    "Mythos Cards",
    "EuroCup",
    "TrendBasket",
    "eFIBA",
    "PBM",
    "Diğer ajans işleri"
  ];

  const projects = await Promise.all(
    projectNames.map((name) =>
      prisma.project.create({
        data: { name, client: name, active: true }
      })
    )
  );

  const admin = await prisma.user.create({
    data: {
      name: "Can",
      email: "can@trendagency.co.uk",
      password: "passTAword123",
      isAdmin: true,
      active: true
    }
  });

  const metehan = await prisma.user.create({
    data: {
      name: "Metehan",
      email: "metehan@trendagency.co.uk",
      password: "password123",
      active: true
    }
  });

  const caner = await prisma.user.create({
    data: {
      name: "Caner Kocabıyık",
      email: "caner.kocabiyik@trendbasket.net",
      password: "password123",
      active: true
    }
  });

  const burak = await prisma.user.create({
    data: {
      name: "Burak Varal",
      email: "burak.varal@trendbasket.net",
      password: "password123",
      active: true
    }
  });

  const sena = await prisma.user.create({
    data: {
      name: "Sena Demirci",
      email: "sena.demirci@trendbasket.net",
      password: "password123",
      active: true
    }
  });

  const allUsers = [admin, metehan, caner, burak, sena];

  for (const user of allUsers) {
    await prisma.userProject.createMany({
      data: projects.map((p) => ({
        userId: user.id,
        projectId: p.id
      }))
    });
  }

  console.log("Seed finished.");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
