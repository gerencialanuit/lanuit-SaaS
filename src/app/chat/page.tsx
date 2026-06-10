import ChatInventario from '@/components/ChatInventario'

export const metadata = {
  title: 'Chat IA — Lunix Lanuit Cloud',
}

export default function ChatPage() {
  return (
    <div className="h-[calc(100vh-0px)] flex flex-col">
      <ChatInventario />
    </div>
  )
}
