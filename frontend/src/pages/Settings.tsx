import { useEffect, useState } from "react";
import { getSettings, saveSettings } from "@/lib/api";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Slider } from "@/components/ui/slider";
import { Settings as SettingsIcon, Mail, MessageCircle, Bell, Shield, Gauge, Save } from "lucide-react";
import { toast } from "sonner";

export default function Settings() {
  const [autoBlock, setAutoBlock] = useState(true);
  const [sensitivity, setSensitivity] = useState([1.0]);
  const [emailEnabled, setEmailEnabled] = useState(false);
  const [emailSender, setEmailSender] = useState("");
  const [emailReceiver, setEmailReceiver] = useState("");
  const [emailPassword, setEmailPassword] = useState("");
  const [telegramEnabled, setTelegramEnabled] = useState(false);
  const [telegramToken, setTelegramToken] = useState("");
  const [telegramChatId, setTelegramChatId] = useState("");

  useEffect(() => {
    async function load() {
      const s = await getSettings();
      setAutoBlock(s.auto_block);
      setSensitivity([s.sensitivity]);
      setEmailEnabled(s.email_enabled);
      setEmailSender(s.email_sender);
      setEmailReceiver(s.email_receiver);
      setTelegramEnabled(s.telegram_enabled);
      setTelegramToken(s.telegram_token);
      setTelegramChatId(s.telegram_chat_id);
    }
    load();
  }, []);

  const handleSave = async () => {
    await saveSettings({
      auto_block: autoBlock,
      sensitivity: sensitivity[0],
      email_enabled: emailEnabled,
      email_sender: emailSender,
      email_receiver: emailReceiver,
      email_password: emailPassword,
      telegram_enabled: telegramEnabled,
      telegram_token: telegramToken,
      telegram_chat_id: telegramChatId,
    });

    toast.success("Settings saved successfully");
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex justify-between">
        <h1 className="text-2xl font-bold flex items-center gap-2">
          <SettingsIcon className="h-6 w-6 text-primary" /> Settings
        </h1>
        <Button onClick={handleSave}>
          <Save className="h-4 w-4 mr-2" /> Save
        </Button>
      </div>

      <Card>
        <CardHeader>
          <Shield className="h-5 w-5 text-primary" />
          <CardTitle>Defense</CardTitle>
          <CardDescription>Automatic blocking</CardDescription>
        </CardHeader>
        <CardContent>
          <Switch checked={autoBlock} onCheckedChange={setAutoBlock} />
          <div className="mt-4">
            <Gauge className="inline h-4 w-4 mr-2" />
            Sensitivity: {sensitivity[0]}
            <Slider value={sensitivity} onValueChange={setSensitivity} max={3} min={0.5} step={0.1} />
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
