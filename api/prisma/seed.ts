import { Prisma, PrismaClient } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function ensureTicket(db: Prisma.TransactionClient, data: Prisma.TicketUncheckedCreateInput) {
  const existing = await db.ticket.findFirst({
    where: { customerId: data.customerId, title: data.title, description: data.description },
    select: { id: true },
  })
  if (!existing) await db.ticket.create({ data })
}

async function main() {
  const [adminHash, agentHash, customerHash] = await Promise.all(
    ['Admin@123', 'Agente@123', 'Cliente@123'].map((password) => bcrypt.hash(password, 10)),
  )

  await prisma.$transaction(async (db) => {
    // Serialize concurrent seed runs so both cannot insert the same example ticket.
    await db.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(34751031)`

    const admin = await db.user.upsert({
      where: { email: 'admin@balcao.dev' },
      update: {},
      create: {
        name: 'Admin',
        email: 'admin@balcao.dev',
        passwordHash: adminHash,
        role: 'admin',
      },
    })

    const agent = await db.user.upsert({
      where: { email: 'agente@balcao.dev' },
      update: {},
      create: {
        name: 'Ana Atendente',
        email: 'agente@balcao.dev',
        passwordHash: agentHash,
        role: 'agent',
      },
    })

    const customer = await db.user.upsert({
      where: { email: 'cliente@balcao.dev' },
      update: {},
      create: {
        name: 'Carlos Cliente',
        email: 'cliente@balcao.dev',
        passwordHash: customerHash,
        role: 'customer',
      },
    })

    await ensureTicket(db, {
      title: 'Não consigo emitir a segunda via do boleto',
      description: 'Quando clico em segunda via aparece uma tela em branco. Preciso pagar até sexta.',
      customerId: customer.id,
    })

    await ensureTicket(db, {
      title: 'Erro ao salvar o perfil',
      description: 'Ao alterar o telefone no perfil aparece a mensagem "erro inesperado".',
      status: 'in_progress',
      category: 'technical',
      priority: 'medium',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [{ authorId: agent.id, body: 'Oi, Carlos! Já estamos olhando o problema.' }],
      },
    })

    await ensureTicket(db, {
      title: 'Dúvida sobre troca de senha',
      description: 'Qual o tamanho mínimo de senha que o sistema aceita?',
      status: 'resolved',
      category: 'account',
      priority: 'low',
      triageStatus: 'done',
      customerId: customer.id,
      assigneeId: agent.id,
      replies: {
        create: [
          { authorId: agent.id, body: 'A senha precisa ter pelo menos 8 caracteres.' },
          { authorId: customer.id, body: 'Obrigado!' },
        ],
      },
    })

    console.log(`seed ok: ${admin.email}, ${agent.email}, ${customer.email}`)
  })
}

main()
  .catch((err) => {
    console.error(err)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())
