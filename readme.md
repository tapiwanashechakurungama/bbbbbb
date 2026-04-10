<?xml version="1.0" encoding="utf-8"?>
<configuration>
    <startup> 
        <supportedRuntime version="v4.0" sku=".NETFramework,Version=v4.7.2" />
    </startup>
    <appSettings>
      <!-- IMAP settings (changed to Outlook/Office365) -->
      <!-- ========== CORRECT TENANT EXMAIL SETTINGS ========== -->

      <!-- ========== CORRECT CUSTOM SERVER SETTINGS ========== -->

      <!-- IMAP (Incoming Mail) Settings -->
      <add key="ImapHost" value="exmail.work" />
      <add key="ImapPort" value="993" />
      <add key="ImapUseSsl" value="true" />
      <add key="ImapUser" value="support@gpzim.com" />
      <add key="ImapPassword" value="5w!Md8m%Q" />
      <!-- 用授权码替换普通密码 -->

      <!-- SMTP (Outgoing Mail) Settings -->
      <add key="SmtpHost" value="exmail.work" />
      <add key="SmtpPort" value="587" />
      <add key="SmtpUser" value="support@gpzim.com" />
      <add key="SmtpPassword" value="5w!Md8m%Q" />
      <!-- 用授权码替换普通密码 -->

      <add key="ConnectionString" value="" />
      
      <!-- Auto-response templates -->
      <!-- Subject is now plain text (no HTML tags for reliability) -->
      <add key="AutoResponseSubject" value="Your support request has been received — {TicketNumber}" />
      
      <!-- HTML email body (properly escaped) -->
      <add key="AutoResponseBody" value="&lt;html&gt;&lt;body style='font-family:Segoe UI,Arial,sans-serif;color:#222;background:#f4f6fa;padding:20px'&gt;&lt;div style='max-width:700px;margin:0 auto;background:#ffffff;border-radius:8px;box-shadow:0 4px 12px rgba(16,24,40,0.06);padding:28px'&gt;&lt;table width='100%' cellpadding='0' cellspacing='0' role='presentation'&gt;&lt;tr&gt;&lt;td style='vertical-align:middle'&gt;&lt;h1 style='margin:0;font-size:20px;color:#0b63b8'&gt;Thank you — we received your request&lt;/h1&gt;&lt;/td&gt;&lt;/tr&gt;&lt;/table&gt;&lt;hr style='border:none;border-top:1px solid #eef2f7;margin:16px 0' /&gt;&lt;p style='margin:0 0 12px'&gt;Hi &lt;strong&gt;{SenderName}&lt;/strong&gt;,&lt;/p&gt;&lt;p style='margin:0 0 12px;color:#333'&gt;Thanks for reaching out — we created a support ticket for your message. Below is a brief summary:&lt;/p&gt;&lt;div style='background:#fbfcff;border:1px solid #e9f0ff;padding:12px;border-radius:6px;margin:12px 0;color:#0b63b8'&gt;&lt;strong&gt;Ticket:&lt;/strong&gt; &lt;strong&gt;{TicketNumber}&lt;/strong&gt;&lt;/div&gt;&lt;h3 style='margin:8px 0 6px;font-size:14px;color:#111'&gt;Subject&lt;/h3&gt;&lt;p style='margin:0 0 12px;color:#555;font-style:italic'&gt;{Subject}&lt;/p&gt;&lt;h3 style='margin:8px 0 6px;font-size:14px;color:#111'&gt;Message preview&lt;/h3&gt;&lt;p style='margin:0 0 12px;color:#444'&gt;{MessageExcerpt}&lt;/p&gt;&lt;p style='margin:0 0 12px;color:#333'&gt;Our support team will review this and respond as soon as possible. Please keep this ticket number for reference.&lt;/p&gt;&lt;div style='margin-top:18px'&gt;&lt;p style='margin:0;color:#333'&gt;Best regards,&lt;/p&gt;&lt;p style='margin:6px 0 0;font-weight:600;color:#0b63b8'&gt;Great People&lt;/p&gt;&lt;/div&gt;&lt;hr style='border:none;border-top:1px solid #eef2f7;margin:18px 0' /&gt;&lt;p style='font-size:12px;color:#888;margin:0'&gt;This is an automated notification — please do not reply to this email. If you need immediate assistance, contact &lt;a href='support@gpzim.com' style='color:#0b63b8'&gt;support@gpzim.com&lt;/a&gt;.&lt;/p&gt;&lt;/div&gt;&lt;/body&gt;&lt;/html&gt;" />
    </appSettings>
    <runtime>
        <assemblyBinding xmlns="urn:schemas-microsoft-com:asm.v1">
            <dependentAssembly>
                <assemblyIdentity name="System.Runtime.CompilerServices.Unsafe" publicKeyToken="b03f5f7f11d50a3a" culture="neutral" />
                <bindingRedirect oldVersion="0.0.0.0-6.0.3.0" newVersion="6.0.3.0" />
            </dependentAssembly>
            <dependentAssembly>
                <assemblyIdentity name="System.Memory" publicKeyToken="cc7b13ffcd2ddd51" culture="neutral" />
                <bindingRedirect oldVersion="0.0.0.0-4.0.5.0" newVersion="4.0.5.0" />
            </dependentAssembly>
            <dependentAssembly>
                <assemblyIdentity name="System.Buffers" publicKeyToken="cc7b13ffcd2ddd51" culture="neutral" />
                <bindingRedirect oldVersion="0.0.0.0-4.0.5.0" newVersion="4.0.5.0" />
            </dependentAssembly>
        </assemblyBinding>
    </runtime>
</configuration>