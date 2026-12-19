from reportlab.lib.pagesizes import letter, A4
from reportlab.pdfgen import canvas
from reportlab.lib.units import inch
from reportlab.lib import colors
from reportlab.platypus import Table, TableStyle, SimpleDocTemplate, Paragraph, Spacer, PageBreak
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
import matplotlib.pyplot as plt
import pandas as pd
import os
from datetime import datetime

def create_charts(df):
    """Generate charts for PDF report"""
    os.makedirs("temp_charts", exist_ok=True)
    
    # Chart 1: Attacks by Protocol
    plt.figure(figsize=(8, 5))
    df['protocol'].value_counts().plot(kind='bar', color='skyblue')
    plt.title('Attacks by Protocol')
    plt.xlabel('Protocol')
    plt.ylabel('Count')
    plt.tight_layout()
    plt.savefig('temp_charts/protocol_chart.png')
    plt.close()
    
    # Chart 2: Top 10 Attacking IPs
    plt.figure(figsize=(10, 5))
    top_ips = df['src_ip'].value_counts().head(10)
    top_ips.plot(kind='barh', color='coral')
    plt.title('Top 10 Attacking IPs')
    plt.xlabel('Number of Attacks')
    plt.tight_layout()
    plt.savefig('temp_charts/top_ips_chart.png')
    plt.close()
    
    # Chart 3: Attack Types Distribution
    plt.figure(figsize=(8, 8))
    df['reason'].value_counts().plot(kind='pie', autopct='%1.1f%%')
    plt.title('Attack Types Distribution')
    plt.ylabel('')
    plt.tight_layout()
    plt.savefig('temp_charts/attack_types_chart.png')
    plt.close()
    
    return [
        'temp_charts/protocol_chart.png',
        'temp_charts/top_ips_chart.png',
        'temp_charts/attack_types_chart.png'
    ]

def export_pdf(df, file_path="NIDS_Report.pdf", project_details=None):
    """
    Enhanced PDF report with charts, statistics, and professional formatting
    """
    doc = SimpleDocTemplate(file_path, pagesize=letter)
    story = []
    styles = getSampleStyleSheet()
    
    # Custom styles
    title_style = ParagraphStyle(
        'CustomTitle',
        parent=styles['Heading1'],
        fontSize=24,
        textColor=colors.HexColor('#FF4B4B'),
        spaceAfter=30,
        alignment=1  # Center
    )
    
    heading_style = ParagraphStyle(
        'CustomHeading',
        parent=styles['Heading2'],
        fontSize=16,
        textColor=colors.HexColor('#2E86AB'),
        spaceAfter=12,
        spaceBefore=12
    )
    
    # COVER PAGE
    story.append(Spacer(1, 2*inch))
    story.append(Paragraph("NIDS Security Report", title_style))
    story.append(Spacer(1, 0.3*inch))

    # Optional details: only printed when provided (see REPORT_* in .env)
    details = project_details or {}
    for label, key in [
        ("Project", "title"),
        ("Team", "team"),
        ("Institution", "college"),
        ("Academic Year", "year"),
        ("Guide", "guide"),
    ]:
        value = details.get(key)
        if value:
            story.append(Paragraph(f"<b>{label}:</b> {value}", styles['Normal']))
            story.append(Spacer(1, 0.1*inch))

    story.append(Paragraph(f"<b>Report Generated:</b> {datetime.now().strftime('%Y-%m-%d %H:%M:%S')}", styles['Normal']))
    
    story.append(PageBreak())
    
    # EXECUTIVE SUMMARY
    story.append(Paragraph("Executive Summary", heading_style))
    story.append(Spacer(1, 0.2*inch))
    
    total_alerts = len(df)
    unique_attackers = df['src_ip'].nunique()
    unique_targets = df['dst_ip'].nunique()
    top_attack = df['reason'].value_counts().idxmax() if not df.empty else "N/A"
    
    summary_text = f"""
    This report summarizes the network security events detected by the NIDS system.
    During the monitoring period, <b>{total_alerts}</b> security alerts were generated,
    originating from <b>{unique_attackers}</b> unique source IPs and targeting 
    <b>{unique_targets}</b> destination IPs. The most common attack type was 
    <b>{top_attack}</b>.
    """
    story.append(Paragraph(summary_text, styles['Normal']))
    story.append(Spacer(1, 0.3*inch))
    
    # KEY STATISTICS
    story.append(Paragraph("Key Statistics", heading_style))
    story.append(Spacer(1, 0.2*inch))
    
    stats_data = [
        ['Metric', 'Value'],
        ['Total Alerts', str(total_alerts)],
        ['Unique Attacker IPs', str(unique_attackers)],
        ['Unique Target IPs', str(unique_targets)],
        ['Most Common Attack', top_attack],
        ['TCP Attacks', str(len(df[df['protocol'] == 'TCP']))],
        ['UDP Attacks', str(len(df[df['protocol'] == 'UDP']))],
    ]
    
    stats_table = Table(stats_data, colWidths=[3*inch, 2*inch])
    stats_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.grey),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, 0), 12),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.beige),
        ('GRID', (0, 0), (-1, -1), 1, colors.black)
    ]))
    story.append(stats_table)
    story.append(PageBreak())
    
    # CHARTS
    if not df.empty:
        story.append(Paragraph("Visual Analysis", heading_style))
        story.append(Spacer(1, 0.2*inch))
        
        chart_files = create_charts(df)
        
        from reportlab.platypus import Image
        for chart in chart_files:
            if os.path.exists(chart):
                img = Image(chart, width=6*inch, height=3.5*inch)
                story.append(img)
                story.append(Spacer(1, 0.3*inch))
        
        story.append(PageBreak())
    
    # DETAILED LOGS (First 50)
    story.append(Paragraph("Detailed Alert Logs (Latest 50)", heading_style))
    story.append(Spacer(1, 0.2*inch))
    
    log_data = [['Timestamp', 'Source IP', 'Dest IP', 'Attack Type']]
    for _, row in df.head(50).iterrows():
        log_data.append([
            str(row['timestamp'])[:19],
            str(row['src_ip']),
            str(row['dst_ip']),
            str(row['reason'])[:30]
        ])
    
    log_table = Table(log_data, colWidths=[1.5*inch, 1.5*inch, 1.5*inch, 2*inch])
    log_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor('#2E86AB')),
        ('TEXTCOLOR', (0, 0), (-1, 0), colors.whitesmoke),
        ('ALIGN', (0, 0), (-1, -1), 'LEFT'),
        ('FONTNAME', (0, 0), (-1, 0), 'Helvetica-Bold'),
        ('FONTSIZE', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 12),
        ('BACKGROUND', (0, 1), (-1, -1), colors.lightgrey),
        ('GRID', (0, 0), (-1, -1), 0.5, colors.black),
        ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, colors.lightgrey])
    ]))
    story.append(log_table)
    story.append(PageBreak())
    
    # RECOMMENDATIONS
    story.append(Paragraph("Security Recommendations", heading_style))
    story.append(Spacer(1, 0.2*inch))
    
    recommendations = f"""
    <b>1. Critical Actions Required:</b><br/>
    • Block the top {min(5, unique_attackers)} attacking IPs permanently<br/>
    • Review firewall rules for ports {', '.join(map(str, df['dst_port'].unique()[:5]))}<br/>
    • Enable rate limiting on frequently targeted services<br/>
    <br/>
    <b>2. System Hardening:</b><br/>
    • Update all systems to latest security patches<br/>
    • Implement intrusion prevention system (IPS)<br/>
    • Enable two-factor authentication on all services<br/>
    <br/>
    <b>3. Monitoring Improvements:</b><br/>
    • Increase log retention to 90 days<br/>
    • Set up automated alert escalation<br/>
    • Conduct weekly security audits<br/>
    <br/>
    <b>4. Incident Response:</b><br/>
    • Document all detected attacks<br/>
    • Notify affected users/systems<br/>
    • Perform forensic analysis on compromised systems<br/>
    """
    story.append(Paragraph(recommendations, styles['Normal']))
    
    # Build PDF
    doc.build(story)
    
    # Cleanup temp charts
    import shutil
    if os.path.exists("temp_charts"):
        shutil.rmtree("temp_charts")
    
    print(f"[SUCCESS] Enhanced PDF report saved to {file_path}")